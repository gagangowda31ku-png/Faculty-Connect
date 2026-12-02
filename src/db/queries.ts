import { desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  appointments,
  availabilityOverrides,
  classrooms,
  departments,
  facultyProfiles,
  notifications,
  timetableSlots,
  users,
} from './schema.ts';
import {
  computeFacultyAvailability,
  ComputedAvailability,
} from '../services/availability.ts';

export interface AssignedStudentSummary {
  id: number;
  fullName: string;
  email: string;
  studentCode: string | null;
}

export interface EnrichedFaculty {
  id: number;
  userId: number | null;
  facultyCode: string;
  fullName: string;
  email: string;
  designation: string;
  departmentId: number;
  department: {
    id: number;
    code: string;
    name: string;
    buildingName: string;
    mapZoneId: string;
    websiteUrl: string;
  };
  officeClassroomId: number | null;
  officeClassroom: {
    id: number;
    code: string;
    name: string;
    type: string;
    buildingName: string;
    floor: number;
  } | null;
  subjects: string[];
  avatarUrl: string | null;
  bio: string;
  assignedStudents: AssignedStudentSummary[];
  availability: ComputedAvailability;
  timetable: Array<{
    id: number;
    facultyId: number;
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    subject: string;
    courseCode: string;
    sessionType: string;
    classroomId: number | null;
    classroom: {
      id: number;
      code: string;
      name: string;
      type: string;
      buildingName: string;
      floor: number;
    } | null;
  }>;
}

export async function getAllEnrichedFaculty(now = new Date()): Promise<EnrichedFaculty[]> {
  try {
    const [
      allFaculty,
      allDepts,
      allRooms,
      allSlots,
      allOverrides,
      allAppointments,
      allUsers,
    ] = await Promise.all([
      db.select().from(facultyProfiles).orderBy(facultyProfiles.fullName),
      db.select().from(departments),
      db.select().from(classrooms),
      db.select().from(timetableSlots).orderBy(timetableSlots.dayOfWeek, timetableSlots.startTime),
      db.select().from(availabilityOverrides),
      db.select().from(appointments),
      db.select().from(users),
    ]);

    const deptMap = new Map(allDepts.map((d) => [d.id, d]));
    const roomMap = new Map(allRooms.map((r) => [r.id, r]));
    const overrideMap = new Map(allOverrides.map((o) => [o.facultyId, o]));

    return allFaculty.map((fac) => {
      const dept = deptMap.get(fac.departmentId) || {
        id: fac.departmentId,
        code: 'GEN',
        name: 'General Studies',
        buildingName: 'Main Hall',
        mapZoneId: 'zone-cse',
        websiteUrl: '',
      };

      const officeRoom = fac.officeClassroomId
        ? roomMap.get(fac.officeClassroomId) || null
        : null;

      const facSlots = allSlots
        .filter((s) => s.facultyId === fac.id)
        .map((s) => {
          const room = s.classroomId ? roomMap.get(s.classroomId) || null : null;
          return {
            id: s.id,
            facultyId: s.facultyId,
            dayOfWeek: s.dayOfWeek,
            startTime: s.startTime,
            endTime: s.endTime,
            subject: s.subject,
            courseCode: s.courseCode,
            sessionType: s.sessionType,
            classroomId: s.classroomId,
            classroom: room
              ? {
                  id: room.id,
                  code: room.code,
                  name: room.name,
                  type: room.type,
                  buildingName: room.buildingName,
                  floor: room.floor,
                }
              : null,
          };
        });

      const facAppointments = allAppointments.filter(
        (a) => a.facultyId === fac.id
      );

      const assignedStudents = allUsers
        .filter((u) => u.role === 'student' && u.mentorFacultyId === fac.id)
        .map((u) => ({
          id: u.id,
          fullName: u.fullName,
          email: u.email,
          studentCode: u.studentCode,
        }));

      const override = overrideMap.get(fac.id) || null;

      const availability = computeFacultyAvailability({
        officeClassroom: officeRoom
          ? {
              id: officeRoom.id,
              code: officeRoom.code,
              name: officeRoom.name,
              type: officeRoom.type,
              buildingName: officeRoom.buildingName,
              floor: officeRoom.floor,
            }
          : null,
        slots: facSlots,
        override,
        appointments: facAppointments,
        verifiedPresentAt: fac.verifiedPresentAt,
        verifiedLocationNote: fac.verifiedLocationNote,
        facultyCreatedAt: fac.createdAt,
        now,
      });

      return {
        id: fac.id,
        userId: fac.userId,
        facultyCode: fac.facultyCode,
        fullName: fac.fullName,
        email: fac.email,
        designation: fac.designation,
        departmentId: fac.departmentId,
        department: {
          id: dept.id,
          code: dept.code,
          name: dept.name,
          buildingName: dept.buildingName,
          mapZoneId: dept.mapZoneId,
          websiteUrl: dept.websiteUrl || '',
        },
        officeClassroomId: fac.officeClassroomId,
        officeClassroom: officeRoom
          ? {
              id: officeRoom.id,
              code: officeRoom.code,
              name: officeRoom.name,
              type: officeRoom.type,
              buildingName: officeRoom.buildingName,
              floor: officeRoom.floor,
            }
          : null,
        subjects: Array.isArray(fac.subjects) ? fac.subjects : [],
        avatarUrl: fac.avatarUrl,
        bio: fac.bio,
        assignedStudents,
        availability,
        timetable: facSlots,
      };
    });
  } catch (error) {
    console.error('Database query failed in getAllEnrichedFaculty:', error);
    throw new Error('Failed to load faculty directory.', { cause: error });
  }
}

export async function getUserNotifications(userId: number) {
  try {
    return await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt))
      .limit(30);
  } catch (error) {
    console.error('Database query failed in getUserNotifications:', error);
    throw new Error('Failed to load notifications.', { cause: error });
  }
}

export async function createNotification(params: {
  userId: number;
  title: string;
  message: string;
  type: 'appointment' | 'availability' | 'reminder' | 'system';
  relatedEntityId?: number;
}) {
  try {
    const [inserted] = await db
      .insert(notifications)
      .values({
        userId: params.userId,
        title: params.title,
        message: params.message,
        type: params.type,
        relatedEntityId: params.relatedEntityId ?? null,
      })
      .returning();
    return inserted;
  } catch (error) {
    console.error('Database query failed in createNotification:', error);
    throw new Error('Failed to create notification.', { cause: error });
  }
}
