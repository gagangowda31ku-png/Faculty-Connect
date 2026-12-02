export type AvailabilityStatus = 'available' | 'busy' | 'away' | 'in_class';

export interface ClassroomSummary {
  id: number;
  code: string;
  name: string;
  type: string;
  buildingName: string;
  floor: number;
}

export interface TimetableSlotSummary {
  id: number;
  facultyId: number;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  subject: string;
  courseCode: string;
  sessionType: string;
  classroomId: number | null;
  classroom: ClassroomSummary | null;
}

export interface OverrideSummary {
  status: string;
  note: string;
  isLocationVerified: boolean;
  isActive: boolean;
  expiresAt: Date | null;
  updatedAt: Date;
}

export interface AppointmentSummary {
  id: number;
  appointmentDate: string;
  startTime: string;
  endTime: string;
  purpose: string;
  status: string;
  updatedAt: Date;
}

export interface ComputedAvailability {
  status: AvailabilityStatus;
  label: string;
  source: 'manual' | 'appointment' | 'timetable' | 'schedule';
  detail: string;
  lastUpdated: string;
  hasActiveOverride: boolean;
  scheduledLocation: ClassroomSummary | null;
  scheduledLocationLabel: string;
  verifiedPresence: {
    isVerified: boolean;
    verifiedAt: string | null;
    note: string | null;
  };
  currentSlot: TimetableSlotSummary | null;
  nextAvailableSlot: {
    date: string;
    startTime: string;
    endTime: string;
    label: string;
  } | null;
}

const STATUS_LABELS: Record<AvailabilityStatus, string> = {
  available: 'Available',
  busy: 'Busy',
  away: 'Away',
  in_class: 'In Class',
};

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// Official PESCE Mandya College Session Windows
export const PESCE_MORNING_START = 9 * 60 + 30; // 09:30
export const PESCE_MORNING_END = 13 * 60 + 45; // 13:45
export const PESCE_AFTERNOON_START = 14 * 60 + 45; // 14:45
export const PESCE_AFTERNOON_END = 16 * 60 + 45; // 16:45

const SESSION_WINDOWS: Array<[number, number]> = [
  [PESCE_MORNING_START, PESCE_MORNING_END],
  [PESCE_AFTERNOON_START, PESCE_AFTERNOON_END],
];

export function isWithinPesceSessionWindow(
  startMins: number,
  endMins: number
): boolean {
  return (
    (startMins >= PESCE_MORNING_START && endMins <= PESCE_MORNING_END) ||
    (startMins >= PESCE_AFTERNOON_START && endMins <= PESCE_AFTERNOON_END)
  );
}

export function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatTimeHHMM(date: Date): string {
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesToTime(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function computeNextAvailableSlot(
  slots: TimetableSlotSummary[],
  approvedAppointments: AppointmentSummary[],
  now: Date
): ComputedAvailability['nextAvailableSlot'] {
  const step = 30;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
    const candidateDate = new Date(now);
    candidateDate.setDate(now.getDate() + dayOffset);
    const dow = candidateDate.getDay();
    if (dow === 0 || dow === 6) continue;

    const dateStr = formatDateISO(candidateDate);
    const daySlots = slots.filter((s) => s.dayOfWeek === dow);
    const dayAppointments = approvedAppointments.filter(
      (a) => a.appointmentDate === dateStr && a.status === 'approved'
    );

    for (const [winStart, winEnd] of SESSION_WINDOWS) {
      for (let m = winStart; m + step <= winEnd; m += step) {
        if (dayOffset === 0 && m < nowMinutes + 15) continue;

        const slotStart = minutesToTime(m);
        const slotEnd = minutesToTime(m + step);

        const blockedByClass = daySlots.some(
          (s) =>
            (s.sessionType === 'lecture' || s.sessionType === 'lab') &&
            timeToMinutes(s.startTime) < m + step &&
            timeToMinutes(s.endTime) > m
        );
        if (blockedByClass) continue;

        const blockedByAppt = dayAppointments.some(
          (a) =>
            timeToMinutes(a.startTime) < m + step &&
            timeToMinutes(a.endTime) > m
        );
        if (blockedByAppt) continue;

        const dayLabel =
          dayOffset === 0
            ? 'Today'
            : dayOffset === 1
              ? 'Tomorrow'
              : `${DAY_NAMES[dow]} ${dateStr.slice(5)}`;

        return {
          date: dateStr,
          startTime: slotStart,
          endTime: slotEnd,
          label: `${dayLabel}, ${slotStart} – ${slotEnd}`,
        };
      }
    }
  }

  return null;
}

export function computeAvailableSlotsForDate(
  slots: TimetableSlotSummary[],
  activeAppointments: AppointmentSummary[],
  dateStr: string,
  now: Date
): Array<{ startTime: string; endTime: string; isConsultation: boolean }> {
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return [];
  const dow = parsed.getDay();
  if (dow === 0 || dow === 6) return [];

  const todayStr = formatDateISO(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const daySlots = slots.filter((s) => s.dayOfWeek === dow);
  const dayAppointments = activeAppointments.filter(
    (a) =>
      a.appointmentDate === dateStr &&
      (a.status === 'approved' ||
        a.status === 'pending' ||
        a.status === 'rescheduled')
  );

  const openSlots: Array<{
    startTime: string;
    endTime: string;
    isConsultation: boolean;
  }> = [];

  for (const [winStart, winEnd] of SESSION_WINDOWS) {
    for (let m = winStart; m + 30 <= winEnd; m += 30) {
      if (dateStr === todayStr && m <= nowMinutes) continue;

      const blockedByClass = daySlots.some(
        (s) =>
          (s.sessionType === 'lecture' || s.sessionType === 'lab') &&
          timeToMinutes(s.startTime) < m + 30 &&
          timeToMinutes(s.endTime) > m
      );
      if (blockedByClass) continue;

      const blockedByAppt = dayAppointments.some(
        (a) =>
          timeToMinutes(a.startTime) < m + 30 && timeToMinutes(a.endTime) > m
      );
      if (blockedByAppt) continue;

      const isConsultation = daySlots.some(
        (s) =>
          s.sessionType === 'consultation' &&
          timeToMinutes(s.startTime) <= m &&
          timeToMinutes(s.endTime) >= m + 30
      );

      openSlots.push({
        startTime: minutesToTime(m),
        endTime: minutesToTime(m + 30),
        isConsultation,
      });
    }
  }

  return openSlots;
}

export function computeFacultyAvailability(params: {
  officeClassroom: ClassroomSummary | null;
  slots: TimetableSlotSummary[];
  override: OverrideSummary | null;
  appointments: AppointmentSummary[];
  verifiedPresentAt: Date | null;
  verifiedLocationNote: string | null;
  facultyCreatedAt: Date;
  now?: Date;
}): ComputedAvailability {
  const now = params.now || new Date();
  const todayStr = formatDateISO(now);
  const dow = now.getDay();
  const currentMins = now.getHours() * 60 + now.getMinutes();

  const currentSlot =
    params.slots.find(
      (s) =>
        s.dayOfWeek === dow &&
        timeToMinutes(s.startTime) <= currentMins &&
        currentMins < timeToMinutes(s.endTime)
    ) || null;

  const activeAppointment =
    params.appointments.find(
      (a) =>
        a.appointmentDate === todayStr &&
        a.status === 'approved' &&
        timeToMinutes(a.startTime) <= currentMins &&
        currentMins < timeToMinutes(a.endTime)
    ) || null;

  const overrideActive =
    params.override &&
    params.override.isActive &&
    (!params.override.expiresAt || params.override.expiresAt > now)
      ? params.override
      : null;

  // Verified physical presence is only true if explicitly checked in within the last 4 hours
  const fourHoursMs = 4 * 60 * 60 * 1000;
  const isRecentlyVerified = Boolean(
    params.verifiedPresentAt &&
      now.getTime() - params.verifiedPresentAt.getTime() <= fourHoursMs
  );

  const verifiedPresence = {
    isVerified: isRecentlyVerified,
    verifiedAt:
      isRecentlyVerified && params.verifiedPresentAt
        ? params.verifiedPresentAt.toISOString()
        : null,
    note: isRecentlyVerified ? params.verifiedLocationNote : null,
  };

  const nextAvailableSlot = computeNextAvailableSlot(
    params.slots,
    params.appointments,
    now
  );

  // 1. Manual Override takes highest priority
  if (overrideActive) {
    const status = (['available', 'busy', 'away', 'in_class'].includes(
      overrideActive.status
    )
      ? overrideActive.status
      : 'available') as AvailabilityStatus;

    const scheduledLocation =
      status === 'in_class' && currentSlot?.classroom
        ? currentSlot.classroom
        : params.officeClassroom;

    return {
      status,
      label: STATUS_LABELS[status],
      source: 'manual',
      detail:
        overrideActive.note ||
        `Faculty updated status to ${STATUS_LABELS[status]}`,
      lastUpdated: overrideActive.updatedAt.toISOString(),
      hasActiveOverride: true,
      scheduledLocation,
      scheduledLocationLabel: scheduledLocation
        ? `Assigned: ${scheduledLocation.code} (${scheduledLocation.buildingName})`
        : 'Assigned location unavailable',
      verifiedPresence,
      currentSlot,
      nextAvailableSlot,
    };
  }

  // 2. Confirmed Appointment Commitment
  if (activeAppointment) {
    return {
      status: 'busy',
      label: STATUS_LABELS.busy,
      source: 'appointment',
      detail: `Scheduled consultation (${activeAppointment.startTime}–${activeAppointment.endTime})`,
      lastUpdated: activeAppointment.updatedAt.toISOString(),
      hasActiveOverride: false,
      scheduledLocation: params.officeClassroom,
      scheduledLocationLabel: params.officeClassroom
        ? `Scheduled Office: ${params.officeClassroom.code} (${params.officeClassroom.buildingName})`
        : 'Office location unassigned',
      verifiedPresence,
      currentSlot,
      nextAvailableSlot,
    };
  }

  // 3. Active Weekly Timetable Entry
  if (currentSlot) {
    if (
      currentSlot.sessionType === 'lecture' ||
      currentSlot.sessionType === 'lab'
    ) {
      const loc = currentSlot.classroom || params.officeClassroom;
      return {
        status: 'in_class',
        label: STATUS_LABELS.in_class,
        source: 'timetable',
        detail: `${currentSlot.courseCode ? `${currentSlot.courseCode} · ` : ''}${currentSlot.subject} (${currentSlot.startTime}–${currentSlot.endTime})`,
        lastUpdated: now.toISOString(),
        hasActiveOverride: false,
        scheduledLocation: loc,
        scheduledLocationLabel: loc
          ? `Scheduled Room: ${loc.code} (${loc.buildingName})`
          : 'Room unassigned',
        verifiedPresence,
        currentSlot,
        nextAvailableSlot,
      };
    }

    return {
      status: 'available',
      label: STATUS_LABELS.available,
      source: 'timetable',
      detail:
        currentSlot.sessionType === 'consultation'
          ? `Consultation Hours (${currentSlot.startTime}–${currentSlot.endTime})`
          : `Free Period (${currentSlot.startTime}–${currentSlot.endTime})`,
      lastUpdated: now.toISOString(),
      hasActiveOverride: false,
      scheduledLocation: params.officeClassroom,
      scheduledLocationLabel: params.officeClassroom
        ? `Scheduled Office: ${params.officeClassroom.code} (${params.officeClassroom.buildingName})`
        : 'Office unassigned',
      verifiedPresence,
      currentSlot,
      nextAvailableSlot,
    };
  }

  // 4. Default outside active timetable / PESCE campus session hours
  const isCampusWeekday = dow >= 1 && dow <= 5;
  const isMorningSession =
    currentMins >= PESCE_MORNING_START && currentMins < PESCE_MORNING_END;
  const isLunchBreak =
    currentMins >= PESCE_MORNING_END && currentMins < PESCE_AFTERNOON_START;
  const isAfternoonSession =
    currentMins >= PESCE_AFTERNOON_START && currentMins < PESCE_AFTERNOON_END;

  let detail =
    'Outside PESCE session hours (09:30–13:45, 14:45–16:45)';
  if (isCampusWeekday) {
    if (isLunchBreak) {
      detail = 'Lunch break (13:45–14:45)';
    } else if (isMorningSession || isAfternoonSession) {
      detail =
        params.slots.length === 0
          ? 'Timetable not assigned yet by Admin'
          : 'No active timetable session right now';
    }
  }

  return {
    status: 'away',
    label: STATUS_LABELS.away,
    source: 'schedule',
    detail,
    lastUpdated: params.facultyCreatedAt.toISOString(),
    hasActiveOverride: false,
    scheduledLocation: params.officeClassroom,
    scheduledLocationLabel: params.officeClassroom
      ? `Office: ${params.officeClassroom.code} (${params.officeClassroom.buildingName})`
      : 'Office unassigned',
    verifiedPresence,
    currentSlot: null,
    nextAvailableSlot,
  };
}
