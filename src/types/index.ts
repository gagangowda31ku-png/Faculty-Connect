export type UserRole = 'student' | 'faculty' | 'admin';
export type AvailabilityStatus = 'available' | 'busy' | 'away' | 'in_class';
export type SessionType = 'lecture' | 'lab' | 'consultation' | 'free';
export type AppointmentStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'rescheduled'
  | 'cancelled';

export interface Department {
  id: number;
  code: string;
  name: string;
  buildingName: string;
  mapZoneId: string;
  websiteUrl: string;
  description: string;
}

export interface Classroom {
  id: number;
  code: string;
  name: string;
  type: 'classroom' | 'laboratory' | 'office' | string;
  buildingName: string;
  floor: number;
  capacity: number;
  mapX: number;
  mapY: number;
  departmentId: number | null;
}

export interface DbUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  role: UserRole;
  studentCode: string | null;
  departmentId: number | null;
  mentorFacultyId: number | null;
  onboarded: boolean;
  createdAt: string;
}

export interface TimetableSlot {
  id: number;
  facultyId: number;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  subject: string;
  courseCode: string;
  sessionType: SessionType | string;
  classroomId: number | null;
  classroom: {
    id: number;
    code: string;
    name: string;
    type: string;
    buildingName: string;
    floor: number;
  } | null;
}

export interface ComputedAvailability {
  status: AvailabilityStatus;
  label: string;
  source: 'manual' | 'appointment' | 'timetable' | 'schedule';
  detail: string;
  lastUpdated: string;
  hasActiveOverride: boolean;
  scheduledLocation: {
    id: number;
    code: string;
    name: string;
    type: string;
    buildingName: string;
    floor: number;
  } | null;
  scheduledLocationLabel: string;
  verifiedPresence: {
    isVerified: boolean;
    verifiedAt: string | null;
    note: string | null;
  };
  currentSlot: TimetableSlot | null;
  nextAvailableSlot: {
    date: string;
    startTime: string;
    endTime: string;
    label: string;
  } | null;
}

export interface AssignedStudentSummary {
  id: number;
  fullName: string;
  email: string;
  studentCode: string | null;
}

export interface FacultyMember {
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
  timetable: TimetableSlot[];
}

export interface AppointmentRecord {
  id: number;
  studentUserId: number;
  facultyId: number;
  appointmentDate: string;
  startTime: string;
  endTime: string;
  purpose: string;
  status: AppointmentStatus;
  facultyNote: string;
  createdAt: string;
  updatedAt: string;
  faculty: {
    id: number;
    facultyCode: string;
    fullName: string;
    designation: string;
    avatarUrl: string | null;
    departmentName: string;
    departmentCode: string;
    officeCode: string;
    buildingName: string;
  } | null;
  student: {
    id: number;
    fullName: string;
    email: string;
    studentCode: string | null;
  } | null;
}

export interface NotificationItem {
  id: number;
  userId: number;
  title: string;
  message: string;
  type: 'appointment' | 'availability' | 'reminder' | 'system' | string;
  isRead: boolean;
  relatedEntityId: number | null;
  createdAt: string;
}

export interface AdminOverviewData {
  totals: {
    students: number;
    faculty: number;
    departments: number;
    classrooms: number;
  };
  availabilityBreakdown: Array<{
    status: string;
    key: AvailabilityStatus;
    count: number;
  }>;
  departmentStats: Array<{
    id: number;
    code: string;
    name: string;
    buildingName: string;
    facultyCount: number;
    availableCount: number;
    roomCount: number;
  }>;
  appointmentStats: {
    total: number;
    pending: number;
    approved: number;
    rescheduled: number;
    rejected: number;
  };
  users: DbUser[];
}
