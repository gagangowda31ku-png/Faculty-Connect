import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const departments = pgTable('departments', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  buildingName: text('building_name').notNull(),
  mapZoneId: text('map_zone_id').notNull(),
  websiteUrl: text('website_url').notNull().default(''),
  description: text('description').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const classrooms = pgTable('classrooms', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  type: text('type').notNull(), // 'classroom' | 'laboratory' | 'office'
  buildingName: text('building_name').notNull(),
  floor: integer('floor').notNull().default(1),
  capacity: integer('capacity').notNull().default(30),
  mapX: integer('map_x').notNull().default(100),
  mapY: integer('map_y').notNull().default(100),
  departmentId: integer('department_id').references(() => departments.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  fullName: text('full_name').notNull(),
  role: text('role').notNull().default('student'), // 'student' | 'faculty' | 'admin'
  studentCode: text('student_code'),
  departmentId: integer('department_id').references(() => departments.id, {
    onDelete: 'set null',
  }),
  mentorFacultyId: integer('mentor_faculty_id'),
  onboarded: boolean('onboarded').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const facultyProfiles = pgTable('faculty_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  facultyCode: text('faculty_code').notNull().unique(),
  fullName: text('full_name').notNull(),
  email: text('email').notNull(),
  designation: text('designation').notNull(),
  departmentId: integer('department_id')
    .references(() => departments.id, { onDelete: 'cascade' })
    .notNull(),
  officeClassroomId: integer('office_classroom_id').references(
    () => classrooms.id,
    { onDelete: 'set null' }
  ),
  subjects: jsonb('subjects').$type<string[]>().notNull().default([]),
  avatarUrl: text('avatar_url'),
  bio: text('bio').notNull().default(''),
  verifiedPresentAt: timestamp('verified_present_at'),
  verifiedLocationNote: text('verified_location_note'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const timetableSlots = pgTable('timetable_slots', {
  id: serial('id').primaryKey(),
  facultyId: integer('faculty_id')
    .references(() => facultyProfiles.id, { onDelete: 'cascade' })
    .notNull(),
  dayOfWeek: integer('day_of_week').notNull(), // 0 = Sunday .. 6 = Saturday
  startTime: text('start_time').notNull(), // HH:MM (24h)
  endTime: text('end_time').notNull(), // HH:MM (24h)
  subject: text('subject').notNull(),
  courseCode: text('course_code').notNull().default(''),
  sessionType: text('session_type').notNull(), // 'lecture' | 'lab' | 'consultation' | 'free'
  classroomId: integer('classroom_id').references(() => classrooms.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const availabilityOverrides = pgTable('availability_overrides', {
  id: serial('id').primaryKey(),
  facultyId: integer('faculty_id')
    .references(() => facultyProfiles.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  status: text('status').notNull(), // 'available' | 'busy' | 'away' | 'in_class'
  note: text('note').notNull().default(''),
  isLocationVerified: boolean('is_location_verified').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  expiresAt: timestamp('expires_at'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const appointments = pgTable('appointments', {
  id: serial('id').primaryKey(),
  studentUserId: integer('student_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  facultyId: integer('faculty_id')
    .references(() => facultyProfiles.id, { onDelete: 'cascade' })
    .notNull(),
  appointmentDate: text('appointment_date').notNull(), // YYYY-MM-DD
  startTime: text('start_time').notNull(), // HH:MM
  endTime: text('end_time').notNull(), // HH:MM
  purpose: text('purpose').notNull(),
  status: text('status').notNull().default('pending'), // 'pending' | 'approved' | 'rejected' | 'rescheduled' | 'cancelled'
  facultyNote: text('faculty_note').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  message: text('message').notNull(),
  type: text('type').notNull().default('system'), // 'appointment' | 'availability' | 'reminder' | 'system'
  isRead: boolean('is_read').notNull().default(false),
  relatedEntityId: integer('related_entity_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const departmentsRelations = relations(departments, ({ many }) => ({
  classrooms: many(classrooms),
  faculty: many(facultyProfiles),
  users: many(users),
}));

export const classroomsRelations = relations(classrooms, ({ one, many }) => ({
  department: one(departments, {
    fields: [classrooms.departmentId],
    references: [departments.id],
  }),
  timetableSlots: many(timetableSlots),
}));

export const usersRelations = relations(users, ({ one, many }) => ({
  department: one(departments, {
    fields: [users.departmentId],
    references: [departments.id],
  }),
  facultyProfile: one(facultyProfiles, {
    fields: [users.id],
    references: [facultyProfiles.userId],
  }),
  appointments: many(appointments),
  notifications: many(notifications),
}));

export const facultyProfilesRelations = relations(
  facultyProfiles,
  ({ one, many }) => ({
    user: one(users, {
      fields: [facultyProfiles.userId],
      references: [users.id],
    }),
    department: one(departments, {
      fields: [facultyProfiles.departmentId],
      references: [departments.id],
    }),
    officeClassroom: one(classrooms, {
      fields: [facultyProfiles.officeClassroomId],
      references: [classrooms.id],
    }),
    timetableSlots: many(timetableSlots),
    override: one(availabilityOverrides, {
      fields: [facultyProfiles.id],
      references: [availabilityOverrides.facultyId],
    }),
    appointments: many(appointments),
  })
);

export const timetableSlotsRelations = relations(timetableSlots, ({ one }) => ({
  faculty: one(facultyProfiles, {
    fields: [timetableSlots.facultyId],
    references: [facultyProfiles.id],
  }),
  classroom: one(classrooms, {
    fields: [timetableSlots.classroomId],
    references: [classrooms.id],
  }),
}));

export const availabilityOverridesRelations = relations(
  availabilityOverrides,
  ({ one }) => ({
    faculty: one(facultyProfiles, {
      fields: [availabilityOverrides.facultyId],
      references: [facultyProfiles.id],
    }),
  })
);

export const appointmentsRelations = relations(appointments, ({ one }) => ({
  student: one(users, {
    fields: [appointments.studentUserId],
    references: [users.id],
  }),
  faculty: one(facultyProfiles, {
    fields: [appointments.facultyId],
    references: [facultyProfiles.id],
  }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(users, {
    fields: [notifications.userId],
    references: [users.id],
  }),
}));
