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
  passwordHash: text('password_hash'),
  role: text('role').notNull().default('STUDENT'), // 'ADMIN' | 'STUDENT'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const userSessions = pgTable(
  'user_sessions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_user_sessions_user').on(table.userId),
    index('idx_user_sessions_expires').on(table.expiresAt),
  ]
);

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
    paidAmount: integer('paid_amount').notNull().default(0),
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

export const messMenuMeals = pgTable(
  'mess_menu_meals',
  {
    id: serial('id').primaryKey(),
    dayOfWeek: text('day_of_week').notNull(), // Monday .. Sunday
    mealType: text('meal_type').notNull(), // Breakfast | Lunch | Evening Snacks | Dinner
    items: text('items').notNull(),
    servingStart: text('serving_start').notNull(),
    servingEnd: text('serving_end').notNull(),
    dietaryNote: text('dietary_note'),
    specialNote: text('special_note'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_mess_menu_day').on(table.dayOfWeek),
    index('idx_mess_menu_meal_type').on(table.mealType),
  ]
);

export const mealRatings = pgTable(
  'meal_ratings',
  {
    id: serial('id').primaryKey(),
    mealId: integer('meal_id')
      .notNull()
      .references(() => messMenuMeals.id, { onDelete: 'cascade' }),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    ratingDate: text('rating_date').notNull(), // YYYY-MM-DD
    rating: integer('rating').notNull(), // 1..5
    feedback: text('feedback'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_meal_ratings_meal').on(table.mealId),
    index('idx_meal_ratings_student').on(table.studentId),
  ]
);

export const lostItems = pgTable(
  'lost_items',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    roomId: integer('room_id').references(() => rooms.id, { onDelete: 'set null' }),
    itemName: text('item_name').notNull(),
    category: text('category').notNull(),
    description: text('description').notNull(),
    lastSeenLocation: text('last_seen_location').notNull(),
    lostDate: text('lost_date').notNull(), // YYYY-MM-DD
    status: text('status').notNull().default('Reported'), // Reported | Searching | Found | Returned
    foundLocation: text('found_location'),
    wardenRemarks: text('warden_remarks'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_lost_items_student').on(table.studentId),
    index('idx_lost_items_status').on(table.status),
  ]
);

export const foodDeliveries = pgTable(
  'food_deliveries',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    roomId: integer('room_id').references(() => rooms.id, { onDelete: 'set null' }),
    platform: text('platform').notNull(),
    restaurantName: text('restaurant_name').notNull(),
    orderReference: text('order_reference').notNull(),
    itemsSummary: text('items_summary').notNull(),
    expectedTime: text('expected_time').notNull(),
    deliveryPersonContact: text('delivery_person_contact'),
    paymentMode: text('payment_mode').notNull().default('Prepaid'), // Prepaid | Cash on Delivery
    deliveryInstructions: text('delivery_instructions'),
    status: text('status').notNull().default('Ordered'), // Ordered | Arrived at Gate | Out for Room Delivery | Delivered to Room | Cancelled
    securityGuardName: text('security_guard_name'),
    gateReceivedAt: text('gate_received_at'),
    deliveredAt: text('delivered_at'),
    securityNotes: text('security_notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_food_deliveries_student').on(table.studentId),
    index('idx_food_deliveries_status').on(table.status),
  ]
);

// Drizzle Relations
export const userSessionsRelations = relations(userSessions, ({ one }) => ({
  user: one(users, {
    fields: [userSessions.userId],
    references: [users.id],
  }),
}));

export const roomsRelations = relations(rooms, ({ many }) => ({
  students: many(students),
  allocations: many(roomAllocations),
  complaints: many(complaints),
  lostItems: many(lostItems),
  foodDeliveries: many(foodDeliveries),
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
  mealRatings: many(mealRatings),
  lostItems: many(lostItems),
  foodDeliveries: many(foodDeliveries),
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

export const messMenuMealsRelations = relations(messMenuMeals, ({ many }) => ({
  ratings: many(mealRatings),
}));

export const mealRatingsRelations = relations(mealRatings, ({ one }) => ({
  meal: one(messMenuMeals, {
    fields: [mealRatings.mealId],
    references: [messMenuMeals.id],
  }),
  student: one(students, {
    fields: [mealRatings.studentId],
    references: [students.id],
  }),
}));

export const lostItemsRelations = relations(lostItems, ({ one }) => ({
  student: one(students, {
    fields: [lostItems.studentId],
    references: [students.id],
  }),
  room: one(rooms, {
    fields: [lostItems.roomId],
    references: [rooms.id],
  }),
}));

export const foodDeliveriesRelations = relations(foodDeliveries, ({ one }) => ({
  student: one(students, {
    fields: [foodDeliveries.studentId],
    references: [students.id],
  }),
  room: one(rooms, {
    fields: [foodDeliveries.roomId],
    references: [rooms.id],
  }),
}));
