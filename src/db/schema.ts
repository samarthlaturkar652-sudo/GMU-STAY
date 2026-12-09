import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  fullName: text('full_name').notNull(),
  role: text('role').notNull().default('STUDENT'), // 'ADMIN' | 'STUDENT'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const rooms = pgTable(
  'rooms',
  {
    id: serial('id').primaryKey(),
    roomNumber: text('room_number').notNull().unique(),
    buildingBlock: text('building_block').notNull(),
    floor: integer('floor').notNull(),
    roomType: text('room_type').notNull(), // Single Sharing | Double Sharing | Triple Sharing | Four Sharing
    totalCapacity: integer('total_capacity').notNull(),
    occupiedBeds: integer('occupied_beds').notNull().default(0),
    monthlyFee: integer('monthly_fee').notNull(),
    status: text('status').notNull().default('Available'), // Available | Partially Occupied | Full | Maintenance
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_rooms_block').on(table.buildingBlock),
    index('idx_rooms_status').on(table.status),
  ]
);

export const students = pgTable(
  'students',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    fullName: text('full_name').notNull(),
    usn: text('usn').notNull().unique(),
    email: text('email').notNull().unique(),
    phone: text('phone').notNull(),
    gender: text('gender').notNull(),
    department: text('department').notNull(),
    semester: integer('semester').notNull(),
    guardianName: text('guardian_name').notNull(),
    guardianPhone: text('guardian_phone').notNull(),
    address: text('address').notNull(),
    admissionDate: text('admission_date').notNull(), // YYYY-MM-DD
    roomId: integer('room_id').references(() => rooms.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_students_room_id').on(table.roomId),
    index('idx_students_department').on(table.department),
  ]
);

export const roomAllocations = pgTable(
  'room_allocations',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    roomId: integer('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'restrict' }),
    checkInDate: text('check_in_date').notNull(),
    checkOutDate: text('check_out_date'),
    status: text('status').notNull().default('Active'), // Active | Transferred | Checked Out
    remarks: text('remarks'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_allocations_student').on(table.studentId),
    index('idx_allocations_room').on(table.roomId),
  ]
);

export const feePayments = pgTable(
  'fee_payments',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    billingMonth: text('billing_month').notNull(), // YYYY-MM
    amount: integer('amount').notNull(),
    paymentDate: text('payment_date').notNull(), // YYYY-MM-DD
    paymentMethod: text('payment_method').notNull(), // UPI | Net Banking | Debit/Credit Card | Cash | Bank Transfer
    transactionRef: text('transaction_ref').notNull().unique(),
    status: text('status').notNull().default('Paid'), // Paid | Pending | Partial
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_fees_student').on(table.studentId),
    index('idx_fees_month').on(table.billingMonth),
    index('idx_fees_status').on(table.status),
  ]
);

export const complaints = pgTable(
  'complaints',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    roomId: integer('room_id').references(() => rooms.id, { onDelete: 'set null' }),
    category: text('category').notNull(), // Electricity | Water supply | Cleaning | Internet | Room maintenance | Food | Other
    title: text('title').notNull(),
    description: text('description').notNull(),
    priority: text('priority').notNull().default('Medium'), // Low | Medium | High
    status: text('status').notNull().default('Pending'), // Pending | In Progress | Resolved
    assignedTo: text('assigned_to'),
    resolutionNotes: text('resolution_notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_complaints_student').on(table.studentId),
    index('idx_complaints_status').on(table.status),
  ]
);

export const visitors = pgTable(
  'visitors',
  {
    id: serial('id').primaryKey(),
    visitorName: text('visitor_name').notNull(),
    visitorPhone: text('visitor_phone').notNull(),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    purpose: text('purpose').notNull(),
    entryTime: text('entry_time').notNull(),
    exitTime: text('exit_time'),
    approvalStatus: text('approval_status').notNull().default('Pending'), // Pending | Approved | Rejected | Checked Out
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_visitors_student').on(table.studentId)]
);

export const attendance = pgTable(
  'attendance',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    date: text('date').notNull(), // YYYY-MM-DD
    entryTime: text('entry_time'),
    exitTime: text('exit_time'),
    status: text('status').notNull().default('Present'), // Present | Out on Pass | Late Entry | Absent
    remarks: text('remarks'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_attendance_student').on(table.studentId),
    index('idx_attendance_date').on(table.date),
  ]
);

export const notices = pgTable('notices', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  content: text('content').notNull(),
  category: text('category').notNull().default('General'),
  postedBy: text('posted_by').notNull(),
  isPinned: boolean('is_pinned').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Drizzle Relations
export const roomsRelations = relations(rooms, ({ many }) => ({
  students: many(students),
  allocations: many(roomAllocations),
  complaints: many(complaints),
}));

export const studentsRelations = relations(students, ({ one, many }) => ({
  user: one(users, {
    fields: [students.userId],
    references: [users.id],
  }),
  room: one(rooms, {
    fields: [students.roomId],
    references: [rooms.id],
  }),
  allocations: many(roomAllocations),
  payments: many(feePayments),
  complaints: many(complaints),
  visitors: many(visitors),
  attendanceRecords: many(attendance),
}));

export const roomAllocationsRelations = relations(roomAllocations, ({ one }) => ({
  student: one(students, {
    fields: [roomAllocations.studentId],
    references: [students.id],
  }),
  room: one(rooms, {
    fields: [roomAllocations.roomId],
    references: [rooms.id],
  }),
}));

export const feePaymentsRelations = relations(feePayments, ({ one }) => ({
  student: one(students, {
    fields: [feePayments.studentId],
    references: [students.id],
  }),
}));

export const complaintsRelations = relations(complaints, ({ one }) => ({
  student: one(students, {
    fields: [complaints.studentId],
    references: [students.id],
  }),
  room: one(rooms, {
    fields: [complaints.roomId],
    references: [rooms.id],
  }),
}));

export const visitorsRelations = relations(visitors, ({ one }) => ({
  student: one(students, {
    fields: [visitors.studentId],
    references: [students.id],
  }),
}));

export const attendanceRelations = relations(attendance, ({ one }) => ({
  student: one(students, {
    fields: [attendance.studentId],
    references: [students.id],
  }),
}));
