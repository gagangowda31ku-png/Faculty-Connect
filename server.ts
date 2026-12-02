import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { and, count, desc, eq, inArray } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import {
  appointments,
  availabilityOverrides,
  classrooms,
  departments,
  facultyProfiles,
  notifications,
  timetableSlots,
  users,
} from './src/db/schema.ts';
import { ensureSeededDatabase } from './src/db/seed.ts';
import {
  createNotification,
  getAllEnrichedFaculty,
  getUserNotifications,
} from './src/db/queries.ts';
import { canSwitchToAdmin } from './src/db/users.ts';
import { AuthRequest, requireAuth, requireRole } from './src/middleware/auth.ts';
import {
  computeAvailableSlotsForDate,
  formatDateISO,
  isWithinPesceSessionWindow,
  timeToMinutes,
} from './src/services/availability.ts';
import { realtimeHub } from './src/services/ws.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_STATUSES = ['available', 'busy', 'away', 'in_class'] as const;
const VALID_SESSION_TYPES = ['lecture', 'lab', 'consultation', 'free'] as const;
const VALID_ROLES = ['student', 'faculty', 'admin'] as const;

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  const PORT = 3000;

  app.use(express.json({ limit: '1mb' }));

  // Ensure initial campus dataset is seeded lazily on first API request
  app.use('/api', async (_req, _res, next) => {
    try {
      await ensureSeededDatabase();
      next();
    } catch (err) {
      console.error('Database seed check failed:', err);
      next();
    }
  });

  // ---------------------------------------------------------------------------
  // Auth & Profile Routes
  // ---------------------------------------------------------------------------
  app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const dbUser = req.dbUser!;
      let facultyProfile = null;
      const linkedFaculty = await db
        .select()
        .from(facultyProfiles)
        .where(eq(facultyProfiles.userId, dbUser.id))
        .limit(1);

      if (linkedFaculty.length > 0) {
        facultyProfile = linkedFaculty[0];
      }

      const [allDepts, unclaimedFaculty] = await Promise.all([
        db.select().from(departments).orderBy(departments.name),
        db
          .select({
            id: facultyProfiles.id,
            facultyCode: facultyProfiles.facultyCode,
            fullName: facultyProfiles.fullName,
            designation: facultyProfiles.designation,
            departmentId: facultyProfiles.departmentId,
            userId: facultyProfiles.userId,
          })
          .from(facultyProfiles)
          .orderBy(facultyProfiles.fullName),
      ]);

      res.json({
        user: dbUser,
        facultyProfile,
        canSwitchRoles: canSwitchToAdmin(dbUser.email, dbUser.role),
        departments: allDepts,
        availableFacultyToClaim: unclaimedFaculty.filter((f) => f.userId === null),
        allFacultySummary: unclaimedFaculty,
      });
    } catch (error) {
      console.error('Failed to load user profile:', error);
      res.status(500).json({ error: 'Failed to load profile' });
    }
  });

  app.post('/api/auth/onboard', requireAuth, async (req: AuthRequest, res) => {
    try {
      const dbUser = req.dbUser!;
      const {
        fullName,
        role,
        departmentId,
        studentCode,
        mentorFacultyId,
        claimFacultyId,
        facultyCode,
        designation,
        subjects,
      } = req.body || {};

      const cleanName =
        typeof fullName === 'string' && fullName.trim().length >= 2
          ? fullName.trim()
          : dbUser.fullName;

      let targetRole: 'student' | 'faculty' | 'admin' = 'student';
      if (role === 'faculty') {
        targetRole = 'faculty';
      } else if (role === 'admin' && canSwitchToAdmin(dbUser.email, dbUser.role)) {
        targetRole = 'admin';
      }

      const parsedDeptId = departmentId ? Number(departmentId) : null;
      const parsedMentorId =
        targetRole === 'student' && mentorFacultyId
          ? Number(mentorFacultyId)
          : dbUser.mentorFacultyId;

      const [updatedUser] = await db
        .update(users)
        .set({
          fullName: cleanName,
          role: targetRole,
          departmentId: parsedDeptId,
          mentorFacultyId: parsedMentorId,
          studentCode:
            targetRole === 'student' && typeof studentCode === 'string'
              ? studentCode.trim()
              : dbUser.studentCode,
          onboarded: true,
        })
        .where(eq(users.id, dbUser.id))
        .returning();

      let linkedFaculty = null;

      if (targetRole === 'faculty') {
        if (claimFacultyId) {
          const facIdNum = Number(claimFacultyId);
          const existing = await db
            .select()
            .from(facultyProfiles)
            .where(eq(facultyProfiles.id, facIdNum))
            .limit(1);

          if (existing.length > 0 && existing[0].userId === null) {
            const [claimed] = await db
              .update(facultyProfiles)
              .set({ userId: updatedUser.id })
              .where(eq(facultyProfiles.id, facIdNum))
              .returning();
            linkedFaculty = claimed;
          }
        }

        if (!linkedFaculty) {
          const alreadyLinked = await db
            .select()
            .from(facultyProfiles)
            .where(eq(facultyProfiles.userId, updatedUser.id))
            .limit(1);

          if (alreadyLinked.length > 0) {
            linkedFaculty = alreadyLinked[0];
          } else {
            const depts = await db.select().from(departments).limit(1);
            const fallbackDeptId = parsedDeptId || depts[0]?.id;
            if (fallbackDeptId) {
              const code =
                typeof facultyCode === 'string' && facultyCode.trim()
                  ? facultyCode.trim().toUpperCase()
                  : `FAC-${Date.now().toString().slice(-4)}`;
              const subjectList = Array.isArray(subjects)
                ? subjects.map((s) => String(s).trim()).filter(Boolean)
                : typeof subjects === 'string'
                  ? subjects
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean)
                  : ['General Advising'];

              const [createdFac] = await db
                .insert(facultyProfiles)
                .values({
                  userId: updatedUser.id,
                  facultyCode: code,
                  fullName: cleanName,
                  email: updatedUser.email,
                  designation:
                    typeof designation === 'string' && designation.trim()
                      ? designation.trim()
                      : 'Assistant Professor',
                  departmentId: fallbackDeptId,
                  subjects: subjectList,
                  bio: 'Faculty member at FacultyConnect.',
                })
                .returning();
              linkedFaculty = createdFac;
            }
          }
        }
      }

      res.json({ user: updatedUser, facultyProfile: linkedFaculty });
    } catch (error) {
      console.error('Onboarding failed:', error);
      res.status(500).json({ error: 'Failed to complete onboarding' });
    }
  });

  app.post('/api/auth/switch-role', requireAuth, async (req: AuthRequest, res) => {
    try {
      const dbUser = req.dbUser!;
      if (!canSwitchToAdmin(dbUser.email, dbUser.role)) {
        res.status(403).json({
          error: 'Only administrators can switch workspace roles.',
        });
        return;
      }

      const { role, facultyProfileId } = req.body || {};
      if (!VALID_ROLES.includes(role)) {
        res.status(400).json({ error: 'Invalid role selected.' });
        return;
      }

      const [updatedUser] = await db
        .update(users)
        .set({ role, onboarded: true })
        .where(eq(users.id, dbUser.id))
        .returning();

      let linkedFaculty = null;
      if (role === 'faculty') {
        const existing = await db
          .select()
          .from(facultyProfiles)
          .where(eq(facultyProfiles.userId, dbUser.id))
          .limit(1);

        if (existing.length > 0 && !facultyProfileId) {
          linkedFaculty = existing[0];
        } else {
          const targetId = facultyProfileId ? Number(facultyProfileId) : null;
          if (targetId) {
            const targetRows = await db
              .select()
              .from(facultyProfiles)
              .where(eq(facultyProfiles.id, targetId))
              .limit(1);
            const target = targetRows[0];
            if (target && (target.userId === null || target.userId === dbUser.id)) {
              await db
                .update(facultyProfiles)
                .set({ userId: null })
                .where(eq(facultyProfiles.userId, dbUser.id));
              const [reassigned] = await db
                .update(facultyProfiles)
                .set({ userId: dbUser.id })
                .where(eq(facultyProfiles.id, targetId))
                .returning();
              linkedFaculty = reassigned || null;
            } else if (target) {
              linkedFaculty = target;
            }
          } else {
            const firstUnclaimed = await db
              .select()
              .from(facultyProfiles)
              .orderBy(facultyProfiles.id)
              .limit(1);
            if (firstUnclaimed.length > 0 && firstUnclaimed[0].userId === null) {
              const [claimed] = await db
                .update(facultyProfiles)
                .set({ userId: dbUser.id })
                .where(eq(facultyProfiles.id, firstUnclaimed[0].id))
                .returning();
              linkedFaculty = claimed;
            }
          }
        }
      }

      res.json({ user: updatedUser, facultyProfile: linkedFaculty });
    } catch (error) {
      console.error('Role switch failed:', error);
      res.status(500).json({ error: 'Failed to switch role' });
    }
  });

  // ---------------------------------------------------------------------------
  // Directory, Faculty Search & Availability Routes
  // ---------------------------------------------------------------------------
  app.get('/api/faculty', requireAuth, async (req: AuthRequest, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
      const departmentId = req.query.departmentId
        ? Number(req.query.departmentId)
        : null;
      const statusFilter =
        typeof req.query.status === 'string' ? req.query.status.trim() : '';

      const allEnriched = await getAllEnrichedFaculty(new Date());

      const stats = {
        total: allEnriched.length,
        available: allEnriched.filter((f) => f.availability.status === 'available').length,
        inClass: allEnriched.filter((f) => f.availability.status === 'in_class').length,
        busy: allEnriched.filter((f) => f.availability.status === 'busy').length,
        away: allEnriched.filter((f) => f.availability.status === 'away').length,
      };

      const filtered = allEnriched.filter((fac) => {
        if (departmentId && fac.departmentId !== departmentId) return false;
        if (
          statusFilter &&
          statusFilter !== 'all' &&
          fac.availability.status !== statusFilter
        ) {
          return false;
        }
        if (q) {
          const matchesName = fac.fullName.toLowerCase().includes(q);
          const matchesCode = fac.facultyCode.toLowerCase().includes(q);
          const matchesDept =
            fac.department.name.toLowerCase().includes(q) ||
            fac.department.code.toLowerCase().includes(q);
          const matchesDesig = fac.designation.toLowerCase().includes(q);
          const matchesSubject = fac.subjects.some((s) =>
            s.toLowerCase().includes(q)
          );
          const matchesStudent = fac.assignedStudents.some(
            (s) =>
              s.fullName.toLowerCase().includes(q) ||
              (s.studentCode || '').toLowerCase().includes(q)
          );
          if (
            !matchesName &&
            !matchesCode &&
            !matchesDept &&
            !matchesDesig &&
            !matchesSubject &&
            !matchesStudent
          ) {
            return false;
          }
        }
        return true;
      });

      const recentlyUpdated = [...allEnriched]
        .sort(
          (a, b) =>
            new Date(b.availability.lastUpdated).getTime() -
            new Date(a.availability.lastUpdated).getTime()
        )
        .slice(0, 5);

      res.json({
        faculty: filtered,
        stats,
        recentlyUpdated,
      });
    } catch (error) {
      console.error('Failed to search faculty:', error);
      res.status(500).json({ error: 'Failed to load faculty directory' });
    }
  });

  app.get('/api/faculty/:id/slots', requireAuth, async (req: AuthRequest, res) => {
    try {
      const facultyId = Number(req.params.id);
      const dateStr =
        typeof req.query.date === 'string' && DATE_RE.test(req.query.date)
          ? req.query.date
          : formatDateISO(new Date());

      if (!Number.isInteger(facultyId) || facultyId <= 0) {
        res.status(400).json({ error: 'Invalid faculty ID' });
        return;
      }

      const [slots, existingAppts] = await Promise.all([
        db
          .select()
          .from(timetableSlots)
          .where(eq(timetableSlots.facultyId, facultyId)),
        db
          .select()
          .from(appointments)
          .where(
            and(
              eq(appointments.facultyId, facultyId),
              eq(appointments.appointmentDate, dateStr)
            )
          ),
      ]);

      const openSlots = computeAvailableSlotsForDate(
        slots.map((s) => ({ ...s, classroom: null })),
        existingAppts,
        dateStr,
        new Date()
      );

      res.json({ date: dateStr, slots: openSlots });
    } catch (error) {
      console.error('Failed to compute available slots:', error);
      res.status(500).json({ error: 'Failed to compute available slots' });
    }
  });

  // ---------------------------------------------------------------------------
  // Campus Map & Reference Data Routes
  // ---------------------------------------------------------------------------
  app.get('/api/campus/map', requireAuth, async (_req: AuthRequest, res) => {
    try {
      const [allDepts, allRooms, enrichedFaculty] = await Promise.all([
        db.select().from(departments).orderBy(departments.name),
        db.select().from(classrooms).orderBy(classrooms.buildingName, classrooms.code),
        getAllEnrichedFaculty(new Date()),
      ]);

      res.json({
        departments: allDepts,
        classrooms: allRooms,
        faculty: enrichedFaculty,
      });
    } catch (error) {
      console.error('Failed to load campus map data:', error);
      res.status(500).json({ error: 'Failed to load campus map data' });
    }
  });

  app.get('/api/departments', requireAuth, async (_req: AuthRequest, res) => {
    try {
      const rows = await db.select().from(departments).orderBy(departments.name);
      res.json(rows);
    } catch (error) {
      console.error('Failed to fetch departments:', error);
      res.status(500).json({ error: 'Failed to fetch departments' });
    }
  });

  app.get('/api/classrooms', requireAuth, async (_req: AuthRequest, res) => {
    try {
      const rows = await db
        .select()
        .from(classrooms)
        .orderBy(classrooms.buildingName, classrooms.code);
      res.json(rows);
    } catch (error) {
      console.error('Failed to fetch classrooms:', error);
      res.status(500).json({ error: 'Failed to fetch classrooms' });
    }
  });

  // ---------------------------------------------------------------------------
  // Faculty Self-Service Routes (Availability Override & Personal Schedule)
  // ---------------------------------------------------------------------------
  app.patch(
    '/api/faculty/me/availability',
    requireAuth,
    requireRole('faculty', 'admin'),
    async (req: AuthRequest, res) => {
      try {
        const dbUser = req.dbUser!;
        const { status, note, isLocationVerified, clearOverride, facultyIdOverride } =
          req.body || {};

        let targetFacultyRows = await db
          .select()
          .from(facultyProfiles)
          .where(eq(facultyProfiles.userId, dbUser.id))
          .limit(1);

        if (
          targetFacultyRows.length === 0 &&
          dbUser.role === 'admin' &&
          facultyIdOverride
        ) {
          targetFacultyRows = await db
            .select()
            .from(facultyProfiles)
            .where(eq(facultyProfiles.id, Number(facultyIdOverride)))
            .limit(1);
        }

        if (targetFacultyRows.length === 0) {
          res.status(404).json({ error: 'No faculty profile linked to this account.' });
          return;
        }

        const fac = targetFacultyRows[0];

        if (clearOverride) {
          await db
            .update(availabilityOverrides)
            .set({ isActive: false, updatedAt: new Date() })
            .where(eq(availabilityOverrides.facultyId, fac.id));

          if (isLocationVerified === false) {
            await db
              .update(facultyProfiles)
              .set({ verifiedPresentAt: null, verifiedLocationNote: null })
              .where(eq(facultyProfiles.id, fac.id));
          }

          realtimeHub.broadcast('availability:updated', {
            facultyId: fac.id,
            fullName: fac.fullName,
            cleared: true,
          });
          res.json({ success: true, cleared: true });
          return;
        }

        if (!VALID_STATUSES.includes(status)) {
          res.status(400).json({
            error: 'Status must be one of available, busy, away, or in_class.',
          });
          return;
        }

        const cleanNote = typeof note === 'string' ? note.trim().slice(0, 200) : '';
        const endOfDay = new Date();
        endOfDay.setHours(23, 59, 59, 999);
        const now = new Date();

        await db
          .insert(availabilityOverrides)
          .values({
            facultyId: fac.id,
            status,
            note: cleanNote,
            isLocationVerified: Boolean(isLocationVerified),
            isActive: true,
            expiresAt: endOfDay,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: availabilityOverrides.facultyId,
            set: {
              status,
              note: cleanNote,
              isLocationVerified: Boolean(isLocationVerified),
              isActive: true,
              expiresAt: endOfDay,
              updatedAt: now,
            },
          });

        if (isLocationVerified === true) {
          const officeRows = fac.officeClassroomId
            ? await db
                .select()
                .from(classrooms)
                .where(eq(classrooms.id, fac.officeClassroomId))
                .limit(1)
            : [];
          const locLabel = officeRows[0]
            ? `Checked in at ${officeRows[0].code} (${officeRows[0].buildingName})`
            : 'Checked in on campus';
          await db
            .update(facultyProfiles)
            .set({
              verifiedPresentAt: now,
              verifiedLocationNote: locLabel,
            })
            .where(eq(facultyProfiles.id, fac.id));
        } else if (isLocationVerified === false) {
          await db
            .update(facultyProfiles)
            .set({
              verifiedPresentAt: null,
              verifiedLocationNote: null,
            })
            .where(eq(facultyProfiles.id, fac.id));
        }

        // Notify students who have active appointments today with this faculty member
        const todayStr = formatDateISO(now);
        const affectedAppointments = await db
          .select()
          .from(appointments)
          .where(
            and(
              eq(appointments.facultyId, fac.id),
              eq(appointments.appointmentDate, todayStr),
              inArray(appointments.status, ['pending', 'approved'])
            )
          );

        for (const appt of affectedAppointments) {
          const notif = await createNotification({
            userId: appt.studentUserId,
            title: 'Faculty Status Updated',
            message: `${fac.fullName} updated status to ${status.replace('_', ' ')}${cleanNote ? `: ${cleanNote}` : '.'}`,
            type: 'availability',
            relatedEntityId: fac.id,
          });
          realtimeHub.sendToUser(appt.studentUserId, 'notification:new', notif);
        }

        realtimeHub.broadcast('availability:updated', {
          facultyId: fac.id,
          fullName: fac.fullName,
          status,
        });

        res.json({ success: true, status });
      } catch (error) {
        console.error('Failed to update availability:', error);
        res.status(500).json({ error: 'Failed to update availability' });
      }
    }
  );

  app.post(
    '/api/faculty/me/timetable',
    requireAuth,
    requireRole('faculty', 'admin'),
    async (req: AuthRequest, res) => {
      try {
        const dbUser = req.dbUser!;
        const {
          dayOfWeek,
          startTime,
          endTime,
          subject,
          courseCode,
          sessionType,
          classroomId,
          facultyIdOverride,
        } = req.body || {};

        let facRows = await db
          .select()
          .from(facultyProfiles)
          .where(eq(facultyProfiles.userId, dbUser.id))
          .limit(1);

        if (
          facRows.length === 0 &&
          dbUser.role === 'admin' &&
          facultyIdOverride
        ) {
          facRows = await db
            .select()
            .from(facultyProfiles)
            .where(eq(facultyProfiles.id, Number(facultyIdOverride)))
            .limit(1);
        }

        if (facRows.length === 0) {
          res.status(404).json({ error: 'No faculty profile linked to this account.' });
          return;
        }

        const dow = Number(dayOfWeek);
        if (!Number.isInteger(dow) || dow < 0 || dow > 6) {
          res.status(400).json({ error: 'Invalid day of week.' });
          return;
        }
        if (!TIME_RE.test(startTime) || !TIME_RE.test(endTime)) {
          res.status(400).json({ error: 'Start and end time must use HH:MM format.' });
          return;
        }
        if (timeToMinutes(startTime) >= timeToMinutes(endTime)) {
          res.status(400).json({ error: 'End time must be after start time.' });
          return;
        }
        if (!VALID_SESSION_TYPES.includes(sessionType)) {
          res.status(400).json({ error: 'Invalid session type.' });
          return;
        }
        if (typeof subject !== 'string' || !subject.trim()) {
          res.status(400).json({ error: 'Subject is required.' });
          return;
        }

        const [created] = await db
          .insert(timetableSlots)
          .values({
            facultyId: facRows[0].id,
            dayOfWeek: dow,
            startTime,
            endTime,
            subject: subject.trim(),
            courseCode: typeof courseCode === 'string' ? courseCode.trim() : '',
            sessionType,
            classroomId: classroomId ? Number(classroomId) : facRows[0].officeClassroomId,
          })
          .returning();

        realtimeHub.broadcast('timetable:updated', { facultyId: facRows[0].id });
        res.status(201).json(created);
      } catch (error) {
        console.error('Failed to add faculty timetable slot:', error);
        res.status(500).json({ error: 'Failed to add timetable slot' });
      }
    }
  );

  app.delete(
    '/api/faculty/me/timetable/:slotId',
    requireAuth,
    requireRole('faculty', 'admin'),
    async (req: AuthRequest, res) => {
      try {
        const dbUser = req.dbUser!;
        const slotId = Number(req.params.slotId);
        if (!Number.isInteger(slotId) || slotId <= 0) {
          res.status(400).json({ error: 'Invalid slot ID.' });
          return;
        }

        const facRows = await db
          .select()
          .from(facultyProfiles)
          .where(eq(facultyProfiles.userId, dbUser.id))
          .limit(1);

        if (facRows.length === 0) {
          res.status(404).json({ error: 'No linked faculty profile.' });
          return;
        }

        const slotRows = await db
          .select()
          .from(timetableSlots)
          .where(eq(timetableSlots.id, slotId))
          .limit(1);

        if (slotRows.length === 0) {
          res.status(404).json({ error: 'Timetable slot not found.' });
          return;
        }
        if (
          slotRows[0].facultyId !== facRows[0].id &&
          dbUser.role !== 'admin'
        ) {
          res.status(403).json({ error: 'You can only delete your own timetable slots.' });
          return;
        }

        await db.delete(timetableSlots).where(eq(timetableSlots.id, slotId));
        realtimeHub.broadcast('timetable:updated', { facultyId: slotRows[0].facultyId });
        res.json({ success: true });
      } catch (error) {
        console.error('Failed to delete timetable slot:', error);
        res.status(500).json({ error: 'Failed to delete timetable slot' });
      }
    }
  );

  // ---------------------------------------------------------------------------
  // Appointments Routes
  // ---------------------------------------------------------------------------
  app.get('/api/appointments', requireAuth, async (req: AuthRequest, res) => {
    try {
      const dbUser = req.dbUser!;
      const [allDepts, allRooms, allFaculty, allUsers, allAppts] =
        await Promise.all([
          db.select().from(departments),
          db.select().from(classrooms),
          db.select().from(facultyProfiles),
          db.select().from(users),
          db
            .select()
            .from(appointments)
            .orderBy(desc(appointments.appointmentDate), appointments.startTime),
        ]);

      const deptMap = new Map(allDepts.map((d) => [d.id, d]));
      const roomMap = new Map(allRooms.map((r) => [r.id, r]));
      const facMap = new Map(allFaculty.map((f) => [f.id, f]));
      const userMap = new Map(allUsers.map((u) => [u.id, u]));

      let visibleAppts = allAppts;
      if (dbUser.role === 'student') {
        visibleAppts = allAppts.filter((a) => a.studentUserId === dbUser.id);
      } else if (dbUser.role === 'faculty') {
        const myFac = allFaculty.find((f) => f.userId === dbUser.id);
        visibleAppts = myFac
          ? allAppts.filter((a) => a.facultyId === myFac.id)
          : [];
      }

      const enriched = visibleAppts.map((a) => {
        const fac = facMap.get(a.facultyId);
        const dept = fac ? deptMap.get(fac.departmentId) : null;
        const office = fac?.officeClassroomId
          ? roomMap.get(fac.officeClassroomId)
          : null;
        const student = userMap.get(a.studentUserId);

        return {
          ...a,
          faculty: fac
            ? {
                id: fac.id,
                facultyCode: fac.facultyCode,
                fullName: fac.fullName,
                designation: fac.designation,
                avatarUrl: fac.avatarUrl,
                departmentName: dept?.name || '',
                departmentCode: dept?.code || '',
                officeCode: office?.code || 'TBD',
                buildingName: office?.buildingName || dept?.buildingName || '',
              }
            : null,
          student: student
            ? {
                id: student.id,
                fullName: student.fullName,
                email: student.email,
                studentCode: student.studentCode,
              }
            : null,
        };
      });

      res.json(enriched);
    } catch (error) {
      console.error('Failed to fetch appointments:', error);
      res.status(500).json({ error: 'Failed to load appointments' });
    }
  });

  app.post('/api/appointments', requireAuth, async (req: AuthRequest, res) => {
    try {
      const dbUser = req.dbUser!;
      const { facultyId, appointmentDate, startTime, endTime, purpose } =
        req.body || {};

      const facIdNum = Number(facultyId);
      if (!Number.isInteger(facIdNum) || facIdNum <= 0) {
        res.status(400).json({ error: 'Valid faculty selection is required.' });
        return;
      }
      if (!DATE_RE.test(appointmentDate)) {
        res.status(400).json({ error: 'Appointment date must be YYYY-MM-DD.' });
        return;
      }
      if (!TIME_RE.test(startTime) || !TIME_RE.test(endTime)) {
        res.status(400).json({ error: 'Start and end time must use HH:MM format.' });
        return;
      }
      const startMins = timeToMinutes(startTime);
      const endMins = timeToMinutes(endTime);
      if (startMins >= endMins) {
        res.status(400).json({ error: 'End time must be after start time.' });
        return;
      }
      if (typeof purpose !== 'string' || purpose.trim().length < 5) {
        res.status(400).json({
          error: 'Please enter a meeting purpose (at least 5 characters).',
        });
        return;
      }

      const facRows = await db
        .select()
        .from(facultyProfiles)
        .where(eq(facultyProfiles.id, facIdNum))
        .limit(1);
      if (facRows.length === 0) {
        res.status(404).json({ error: 'Faculty member not found.' });
        return;
      }

      const parsedDate = new Date(`${appointmentDate}T00:00:00`);
      const dow = parsedDate.getDay();
      if (dow === 0 || dow === 6) {
        res.status(400).json({
          error: 'Appointments can only be requested on Monday through Friday.',
        });
        return;
      }
      if (!isWithinPesceSessionWindow(startMins, endMins)) {
        res.status(400).json({
          error:
            'Appointments must be within PESCE session hours (09:30–13:45 or 14:45–16:45).',
        });
        return;
      }

      const [facSlots, existingAppts] = await Promise.all([
        db
          .select()
          .from(timetableSlots)
          .where(
            and(
              eq(timetableSlots.facultyId, facIdNum),
              eq(timetableSlots.dayOfWeek, dow)
            )
          ),
        db
          .select()
          .from(appointments)
          .where(
            and(
              eq(appointments.facultyId, facIdNum),
              eq(appointments.appointmentDate, appointmentDate)
            )
          ),
      ]);

      const classConflict = facSlots.some(
        (s) =>
          (s.sessionType === 'lecture' || s.sessionType === 'lab') &&
          timeToMinutes(s.startTime) < endMins &&
          timeToMinutes(s.endTime) > startMins
      );
      if (classConflict) {
        res.status(409).json({
          error: 'Selected time conflicts with a scheduled class or laboratory session.',
        });
        return;
      }

      const apptConflict = existingAppts.some(
        (a) =>
          (a.status === 'approved' || a.status === 'pending' || a.status === 'rescheduled') &&
          timeToMinutes(a.startTime) < endMins &&
          timeToMinutes(a.endTime) > startMins
      );
      if (apptConflict) {
        res.status(409).json({
          error: 'That time slot is already booked or pending with this faculty member.',
        });
        return;
      }

      const [created] = await db
        .insert(appointments)
        .values({
          studentUserId: dbUser.id,
          facultyId: facIdNum,
          appointmentDate,
          startTime,
          endTime,
          purpose: purpose.trim().slice(0, 300),
          status: 'pending',
          facultyNote: '',
        })
        .returning();

      const fac = facRows[0];
      if (fac.userId) {
        const notif = await createNotification({
          userId: fac.userId,
          title: 'New Appointment Request',
          message: `${dbUser.fullName} requested a meeting on ${appointmentDate} at ${startTime}.`,
          type: 'appointment',
          relatedEntityId: created.id,
        });
        realtimeHub.sendToUser(fac.userId, 'notification:new', notif);
      }

      realtimeHub.broadcast('appointment:updated', {
        appointmentId: created.id,
        facultyId: facIdNum,
        studentUserId: dbUser.id,
      });

      res.status(201).json(created);
    } catch (error) {
      console.error('Failed to create appointment:', error);
      res.status(500).json({ error: 'Failed to submit appointment request' });
    }
  });

  app.patch('/api/appointments/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const dbUser = req.dbUser!;
      const apptId = Number(req.params.id);
      if (!Number.isInteger(apptId) || apptId <= 0) {
        res.status(400).json({ error: 'Invalid appointment ID.' });
        return;
      }

      const existingRows = await db
        .select()
        .from(appointments)
        .where(eq(appointments.id, apptId))
        .limit(1);
      if (existingRows.length === 0) {
        res.status(404).json({ error: 'Appointment not found.' });
        return;
      }

      const existing = existingRows[0];
      const facRows = await db
        .select()
        .from(facultyProfiles)
        .where(eq(facultyProfiles.id, existing.facultyId))
        .limit(1);
      const fac = facRows[0];

      const { action, appointmentDate, startTime, endTime, facultyNote } =
        req.body || {};

      if (action === 'cancel') {
        if (existing.studentUserId !== dbUser.id && dbUser.role !== 'admin') {
          res.status(403).json({ error: 'You cannot cancel another student’s appointment.' });
          return;
        }
        const [updated] = await db
          .update(appointments)
          .set({ status: 'cancelled', updatedAt: new Date() })
          .where(eq(appointments.id, apptId))
          .returning();

        realtimeHub.broadcast('appointment:updated', {
          appointmentId: apptId,
          facultyId: existing.facultyId,
        });
        res.json(updated);
        return;
      }

      // Faculty or Admin action: approve, reject, reschedule
      const isOwningFaculty = fac && fac.userId === dbUser.id;
      if (!isOwningFaculty && dbUser.role !== 'admin') {
        res.status(403).json({
          error: 'Only the assigned faculty member or an administrator can update this request.',
        });
        return;
      }

      if (!['approve', 'reject', 'reschedule'].includes(action)) {
        res.status(400).json({ error: 'Invalid appointment action.' });
        return;
      }

      let nextStatus =
        action === 'approve'
          ? 'approved'
          : action === 'reject'
            ? 'rejected'
            : 'rescheduled';

      let nextDate = existing.appointmentDate;
      let nextStart = existing.startTime;
      let nextEnd = existing.endTime;

      if (action === 'reschedule') {
        if (!DATE_RE.test(appointmentDate) || !TIME_RE.test(startTime) || !TIME_RE.test(endTime)) {
          res.status(400).json({
            error: 'Rescheduling requires valid appointmentDate, startTime, and endTime.',
          });
          return;
        }
        if (timeToMinutes(startTime) >= timeToMinutes(endTime)) {
          res.status(400).json({ error: 'End time must be after start time.' });
          return;
        }
        nextDate = appointmentDate;
        nextStart = startTime;
        nextEnd = endTime;
      }

      if (nextStatus === 'approved' || nextStatus === 'rescheduled') {
        const sameDayAppts = await db
          .select()
          .from(appointments)
          .where(
            and(
              eq(appointments.facultyId, existing.facultyId),
              eq(appointments.appointmentDate, nextDate)
            )
          );
        const conflict = sameDayAppts.some(
          (a) =>
            a.id !== apptId &&
            a.status === 'approved' &&
            timeToMinutes(a.startTime) < timeToMinutes(nextEnd) &&
            timeToMinutes(a.endTime) > timeToMinutes(nextStart)
        );
        if (conflict) {
          res.status(409).json({
            error: 'Conflict: Another approved appointment already occupies this time slot.',
          });
          return;
        }
      }

      const cleanNote =
        typeof facultyNote === 'string' ? facultyNote.trim().slice(0, 250) : existing.facultyNote;

      const [updated] = await db
        .update(appointments)
        .set({
          status: nextStatus,
          appointmentDate: nextDate,
          startTime: nextStart,
          endTime: nextEnd,
          facultyNote: cleanNote,
          updatedAt: new Date(),
        })
        .where(eq(appointments.id, apptId))
        .returning();

      const statusWord =
        nextStatus === 'approved'
          ? 'approved'
          : nextStatus === 'rejected'
            ? 'declined'
            : 'rescheduled';
      const notif = await createNotification({
        userId: existing.studentUserId,
        title: `Appointment ${statusWord.charAt(0).toUpperCase() + statusWord.slice(1)}`,
        message: `${fac?.fullName || 'Faculty'} ${statusWord} your appointment for ${nextDate} at ${nextStart}${cleanNote ? ` — "${cleanNote}"` : '.'}`,
        type: 'appointment',
        relatedEntityId: apptId,
      });

      realtimeHub.sendToUser(existing.studentUserId, 'notification:new', notif);
      realtimeHub.broadcast('appointment:updated', {
        appointmentId: apptId,
        facultyId: existing.facultyId,
        studentUserId: existing.studentUserId,
      });
      realtimeHub.broadcast('availability:updated', {
        facultyId: existing.facultyId,
      });

      res.json(updated);
    } catch (error) {
      console.error('Failed to update appointment:', error);
      res.status(500).json({ error: 'Failed to update appointment' });
    }
  });

  // ---------------------------------------------------------------------------
  // Notifications Routes
  // ---------------------------------------------------------------------------
  app.get('/api/notifications', requireAuth, async (req: AuthRequest, res) => {
    try {
      const list = await getUserNotifications(req.dbUser!.id);
      res.json(list);
    } catch (error) {
      console.error('Failed to load notifications:', error);
      res.status(500).json({ error: 'Failed to load notifications' });
    }
  });

  app.patch(
    '/api/notifications/read-all',
    requireAuth,
    async (req: AuthRequest, res) => {
      try {
        await db
          .update(notifications)
          .set({ isRead: true })
          .where(eq(notifications.userId, req.dbUser!.id));
        res.json({ success: true });
      } catch (error) {
        console.error('Failed to mark notifications read:', error);
        res.status(500).json({ error: 'Failed to mark notifications read' });
      }
    }
  );

  app.patch(
    '/api/notifications/:id/read',
    requireAuth,
    async (req: AuthRequest, res) => {
      try {
        const id = Number(req.params.id);
        await db
          .update(notifications)
          .set({ isRead: true })
          .where(
            and(eq(notifications.id, id), eq(notifications.userId, req.dbUser!.id))
          );
        res.json({ success: true });
      } catch (error) {
        console.error('Failed to mark notification read:', error);
        res.status(500).json({ error: 'Failed to mark notification read' });
      }
    }
  );

  // ---------------------------------------------------------------------------
  // Admin Management Routes
  // ---------------------------------------------------------------------------
  app.get(
    '/api/admin/overview',
    requireAuth,
    requireRole('admin'),
    async (_req: AuthRequest, res) => {
      try {
        const [
          studentRows,
          allDepts,
          allRooms,
          enrichedFaculty,
          allAppts,
          allUsers,
        ] = await Promise.all([
          db
            .select({ value: count() })
            .from(users)
            .where(eq(users.role, 'student')),
          db.select().from(departments).orderBy(departments.name),
          db.select().from(classrooms),
          getAllEnrichedFaculty(new Date()),
          db.select().from(appointments),
          db.select().from(users).orderBy(users.fullName),
        ]);

        const availabilityBreakdown = [
          {
            status: 'Available',
            key: 'available',
            count: enrichedFaculty.filter((f) => f.availability.status === 'available').length,
          },
          {
            status: 'In Class',
            key: 'in_class',
            count: enrichedFaculty.filter((f) => f.availability.status === 'in_class').length,
          },
          {
            status: 'Busy',
            key: 'busy',
            count: enrichedFaculty.filter((f) => f.availability.status === 'busy').length,
          },
          {
            status: 'Away',
            key: 'away',
            count: enrichedFaculty.filter((f) => f.availability.status === 'away').length,
          },
        ];

        const departmentStats = allDepts.map((d) => {
          const deptFac = enrichedFaculty.filter((f) => f.departmentId === d.id);
          return {
            id: d.id,
            code: d.code,
            name: d.name,
            buildingName: d.buildingName,
            facultyCount: deptFac.length,
            availableCount: deptFac.filter((f) => f.availability.status === 'available').length,
            roomCount: allRooms.filter((r) => r.departmentId === d.id).length,
          };
        });

        const appointmentStats = {
          total: allAppts.length,
          pending: allAppts.filter((a) => a.status === 'pending').length,
          approved: allAppts.filter((a) => a.status === 'approved').length,
          rescheduled: allAppts.filter((a) => a.status === 'rescheduled').length,
          rejected: allAppts.filter((a) => a.status === 'rejected').length,
        };

        res.json({
          totals: {
            students: Number(studentRows[0]?.value || 0),
            faculty: enrichedFaculty.length,
            departments: allDepts.length,
            classrooms: allRooms.length,
          },
          availabilityBreakdown,
          departmentStats,
          appointmentStats,
          users: allUsers,
        });
      } catch (error) {
        console.error('Failed to fetch admin overview:', error);
        res.status(500).json({ error: 'Failed to load admin overview' });
      }
    }
  );

  app.patch(
    '/api/admin/users/:id/role',
    requireAuth,
    requireRole('admin'),
    async (req: AuthRequest, res) => {
      try {
        const userId = Number(req.params.id);
        const { role, departmentId, mentorFacultyId } = req.body || {};
        if (role && !VALID_ROLES.includes(role)) {
          res.status(400).json({ error: 'Invalid role.' });
          return;
        }
        const updateSet: Record<string, unknown> = {};
        if (role) updateSet.role = role;
        if (departmentId !== undefined) {
          updateSet.departmentId = departmentId ? Number(departmentId) : null;
        }
        if (mentorFacultyId !== undefined) {
          updateSet.mentorFacultyId = mentorFacultyId
            ? Number(mentorFacultyId)
            : null;
        }

        const [updated] = await db
          .update(users)
          .set(updateSet)
          .where(eq(users.id, userId))
          .returning();
        realtimeHub.broadcast('availability:updated', { userId });
        res.json(updated);
      } catch (error) {
        console.error('Failed to update user role:', error);
        res.status(500).json({ error: 'Failed to update user role' });
      }
    }
  );

  app.post(
    '/api/admin/departments',
    requireAuth,
    requireRole('admin'),
    async (req: AuthRequest, res) => {
      try {
        const { code, name, buildingName, mapZoneId, websiteUrl, description } =
          req.body || {};
        if (!code?.trim() || !name?.trim() || !buildingName?.trim()) {
          res.status(400).json({
            error: 'Department code, name, and building name are required.',
          });
          return;
        }
        const [created] = await db
          .insert(departments)
          .values({
            code: code.trim().toUpperCase(),
            name: name.trim(),
            buildingName: buildingName.trim(),
            mapZoneId:
              typeof mapZoneId === 'string' && mapZoneId.trim()
                ? mapZoneId.trim()
                : 'zone-cs',
            websiteUrl:
              typeof websiteUrl === 'string' ? websiteUrl.trim() : '',
            description: typeof description === 'string' ? description.trim() : '',
          })
          .returning();
        res.status(201).json(created);
      } catch (error) {
        console.error('Failed to create department:', error);
        res.status(500).json({ error: 'Failed to create department (check duplicate code)' });
      }
    }
  );

  app.delete(
    '/api/admin/departments/:id',
    requireAuth,
    requireRole('admin'),
    async (req: AuthRequest, res) => {
      try {
        const id = Number(req.params.id);
        await db.delete(departments).where(eq(departments.id, id));
        res.json({ success: true });
      } catch (error) {
        console.error('Failed to delete department:', error);
        res.status(500).json({ error: 'Failed to delete department' });
      }
    }
  );

  app.post(
    '/api/admin/classrooms',
    requireAuth,
    requireRole('admin'),
    async (req: AuthRequest, res) => {
      try {
        const { code, name, type, buildingName, floor, capacity, departmentId, mapX, mapY } =
          req.body || {};
        if (!code?.trim() || !name?.trim() || !buildingName?.trim()) {
          res.status(400).json({ error: 'Room code, name, and building are required.' });
          return;
        }
        const roomType = ['classroom', 'laboratory', 'office'].includes(type)
          ? type
          : 'classroom';

        const [created] = await db
          .insert(classrooms)
          .values({
            code: code.trim().toUpperCase(),
            name: name.trim(),
            type: roomType,
            buildingName: buildingName.trim(),
            floor: Number(floor) || 1,
            capacity: Number(capacity) || 30,
            mapX: Number(mapX) || 160,
            mapY: Number(mapY) || 150,
            departmentId: departmentId ? Number(departmentId) : null,
          })
          .returning();
        res.status(201).json(created);
      } catch (error) {
        console.error('Failed to create classroom:', error);
        res.status(500).json({ error: 'Failed to create room (check duplicate code)' });
      }
    }
  );

  app.delete(
    '/api/admin/classrooms/:id',
    requireAuth,
    requireRole('admin'),
    async (req: AuthRequest, res) => {
      try {
        const id = Number(req.params.id);
        await db.delete(classrooms).where(eq(classrooms.id, id));
        res.json({ success: true });
      } catch (error) {
        console.error('Failed to delete classroom:', error);
        res.status(500).json({ error: 'Failed to delete classroom' });
      }
    }
  );

  app.post(
    '/api/admin/faculty',
    requireAuth,
    requireRole('admin'),
    async (req: AuthRequest, res) => {
      try {
        const {
          facultyCode,
          fullName,
          email,
          designation,
          departmentId,
          officeClassroomId,
          subjects,
          bio,
        } = req.body || {};

        if (!facultyCode?.trim() || !fullName?.trim() || !email?.trim() || !departmentId) {
          res.status(400).json({
            error: 'Faculty ID, name, email, and department are required.',
          });
          return;
        }

        const subjectArr = Array.isArray(subjects)
          ? subjects.map((s) => String(s).trim()).filter(Boolean)
          : typeof subjects === 'string'
            ? subjects
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
            : [];

        const [created] = await db
          .insert(facultyProfiles)
          .values({
            facultyCode: facultyCode.trim().toUpperCase(),
            fullName: fullName.trim(),
            email: email.trim().toLowerCase(),
            designation: designation?.trim() || 'Assistant Professor',
            departmentId: Number(departmentId),
            officeClassroomId: officeClassroomId ? Number(officeClassroomId) : null,
            subjects: subjectArr,
            bio: typeof bio === 'string' ? bio.trim() : '',
          })
          .returning();

        realtimeHub.broadcast('availability:updated', { facultyId: created.id });
        res.status(201).json(created);
      } catch (error) {
        console.error('Failed to create faculty member:', error);
        res.status(500).json({ error: 'Failed to add faculty member (check duplicate ID)' });
      }
    }
  );

  app.delete(
    '/api/admin/faculty/:id',
    requireAuth,
    requireRole('admin'),
    async (req: AuthRequest, res) => {
      try {
        const id = Number(req.params.id);
        await db.delete(facultyProfiles).where(eq(facultyProfiles.id, id));
        realtimeHub.broadcast('availability:updated', { facultyId: id });
        res.json({ success: true });
      } catch (error) {
        console.error('Failed to delete faculty member:', error);
        res.status(500).json({ error: 'Failed to delete faculty member' });
      }
    }
  );

  app.post(
    '/api/admin/timetables',
    requireAuth,
    requireRole('admin'),
    async (req: AuthRequest, res) => {
      try {
        const {
          facultyId,
          dayOfWeek,
          startTime,
          endTime,
          subject,
          courseCode,
          sessionType,
          classroomId,
        } = req.body || {};

        const facId = Number(facultyId);
        const dow = Number(dayOfWeek);
        if (!facId || dow < 0 || dow > 6 || !TIME_RE.test(startTime) || !TIME_RE.test(endTime)) {
          res.status(400).json({ error: 'Valid faculty, weekday, and HH:MM times are required.' });
          return;
        }
        if (timeToMinutes(startTime) >= timeToMinutes(endTime)) {
          res.status(400).json({ error: 'End time must be after start time.' });
          return;
        }
        if (!VALID_SESSION_TYPES.includes(sessionType)) {
          res.status(400).json({ error: 'Invalid session type.' });
          return;
        }

        const [created] = await db
          .insert(timetableSlots)
          .values({
            facultyId: facId,
            dayOfWeek: dow,
            startTime,
            endTime,
            subject: subject?.trim() || 'Scheduled Session',
            courseCode: courseCode?.trim() || '',
            sessionType,
            classroomId: classroomId ? Number(classroomId) : null,
          })
          .returning();

        realtimeHub.broadcast('timetable:updated', { facultyId: facId });
        res.status(201).json(created);
      } catch (error) {
        console.error('Failed to create timetable slot:', error);
        res.status(500).json({ error: 'Failed to add timetable slot' });
      }
    }
  );

  app.post(
    '/api/admin/timetables/bulk',
    requireAuth,
    requireRole('admin'),
    async (req: AuthRequest, res) => {
      try {
        const { rows } = req.body || {};
        if (!Array.isArray(rows) || rows.length === 0) {
          res.status(400).json({ error: 'Provide at least one timetable row to import.' });
          return;
        }

        const [allFaculty, allRooms] = await Promise.all([
          db.select().from(facultyProfiles),
          db.select().from(classrooms),
        ]);
        const facByCode = new Map(
          allFaculty.map((f) => [f.facultyCode.toUpperCase(), f])
        );
        const roomByCode = new Map(
          allRooms.map((r) => [r.code.toUpperCase(), r])
        );

        const toInsert: Array<typeof timetableSlots.$inferInsert> = [];
        for (const r of rows) {
          const fac = facByCode.get(String(r.facultyCode || '').trim().toUpperCase());
          if (!fac) continue;
          const dow = Number(r.dayOfWeek);
          if (!Number.isInteger(dow) || dow < 0 || dow > 6) continue;
          if (!TIME_RE.test(String(r.startTime)) || !TIME_RE.test(String(r.endTime))) continue;
          if (timeToMinutes(r.startTime) >= timeToMinutes(r.endTime)) continue;
          const sessionType = VALID_SESSION_TYPES.includes(r.sessionType)
            ? r.sessionType
            : 'lecture';
          const room = roomByCode.get(String(r.classroomCode || '').trim().toUpperCase());

          toInsert.push({
            facultyId: fac.id,
            dayOfWeek: dow,
            startTime: String(r.startTime),
            endTime: String(r.endTime),
            subject: String(r.subject || 'Course Session').trim(),
            courseCode: String(r.courseCode || '').trim(),
            sessionType,
            classroomId: room?.id ?? fac.officeClassroomId,
          });
        }

        if (toInsert.length === 0) {
          res.status(400).json({
            error:
              'No valid rows matched existing Faculty IDs and HH:MM time formats.',
          });
          return;
        }

        const inserted = await db
          .insert(timetableSlots)
          .values(toInsert)
          .returning();

        realtimeHub.broadcast('timetable:updated', { bulkCount: inserted.length });
        res.status(201).json({ importedCount: inserted.length });
      } catch (error) {
        console.error('Bulk timetable import failed:', error);
        res.status(500).json({ error: 'Failed to import timetable rows' });
      }
    }
  );

  app.delete(
    '/api/admin/timetables/:id',
    requireAuth,
    requireRole('admin'),
    async (req: AuthRequest, res) => {
      try {
        const id = Number(req.params.id);
        await db.delete(timetableSlots).where(eq(timetableSlots.id, id));
        realtimeHub.broadcast('timetable:updated', { deletedId: id });
        res.json({ success: true });
      } catch (error) {
        console.error('Failed to delete timetable slot:', error);
        res.status(500).json({ error: 'Failed to delete timetable slot' });
      }
    }
  );

  // Attach WebSocket Hub on the same HTTP server (port 3000)
  realtimeHub.attach(server);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`FacultyConnect server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
