import { isDatabaseConfigured, pool } from './index.ts';

declare global {
  var _dbInitPromise: Promise<void> | undefined;
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS "users" (
  "id" serial PRIMARY KEY NOT NULL,
  "uid" text NOT NULL UNIQUE,
  "email" text NOT NULL UNIQUE,
  "full_name" text NOT NULL,
  "password_hash" text,
  "role" text DEFAULT 'STUDENT' NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "password_hash" text;

CREATE TABLE IF NOT EXISTS "user_sessions" (
  "id" serial PRIMARY KEY NOT NULL,
  "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "token_hash" text NOT NULL UNIQUE,
  "expires_at" timestamp NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_user_sessions_user" ON "user_sessions" ("user_id");
CREATE INDEX IF NOT EXISTS "idx_user_sessions_expires" ON "user_sessions" ("expires_at");

CREATE TABLE IF NOT EXISTS "rooms" (
  "id" serial PRIMARY KEY NOT NULL,
  "room_number" text NOT NULL UNIQUE,
  "building_block" text NOT NULL,
  "floor" integer NOT NULL,
  "room_type" text NOT NULL,
  "total_capacity" integer NOT NULL,
  "occupied_beds" integer DEFAULT 0 NOT NULL,
  "monthly_fee" integer NOT NULL,
  "status" text DEFAULT 'Available' NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_rooms_block" ON "rooms" ("building_block");
CREATE INDEX IF NOT EXISTS "idx_rooms_status" ON "rooms" ("status");

CREATE TABLE IF NOT EXISTS "students" (
  "id" serial PRIMARY KEY NOT NULL,
  "user_id" integer REFERENCES "users"("id") ON DELETE SET NULL,
  "full_name" text NOT NULL,
  "usn" text NOT NULL UNIQUE,
  "email" text NOT NULL UNIQUE,
  "phone" text NOT NULL,
  "gender" text NOT NULL,
  "department" text NOT NULL,
  "semester" integer NOT NULL,
  "guardian_name" text NOT NULL,
  "guardian_phone" text NOT NULL,
  "address" text NOT NULL,
  "admission_date" text NOT NULL,
  "room_id" integer REFERENCES "rooms"("id") ON DELETE SET NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_students_room_id" ON "students" ("room_id");
CREATE INDEX IF NOT EXISTS "idx_students_department" ON "students" ("department");

CREATE TABLE IF NOT EXISTS "room_allocations" (
  "id" serial PRIMARY KEY NOT NULL,
  "student_id" integer NOT NULL REFERENCES "students"("id") ON DELETE CASCADE,
  "room_id" integer NOT NULL REFERENCES "rooms"("id") ON DELETE RESTRICT,
  "check_in_date" text NOT NULL,
  "check_out_date" text,
  "status" text DEFAULT 'Active' NOT NULL,
  "remarks" text,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_allocations_student" ON "room_allocations" ("student_id");
CREATE INDEX IF NOT EXISTS "idx_allocations_room" ON "room_allocations" ("room_id");

CREATE TABLE IF NOT EXISTS "fee_payments" (
  "id" serial PRIMARY KEY NOT NULL,
  "student_id" integer NOT NULL REFERENCES "students"("id") ON DELETE CASCADE,
  "billing_month" text NOT NULL,
  "amount" integer NOT NULL,
  "paid_amount" integer DEFAULT 0 NOT NULL,
  "payment_date" text NOT NULL,
  "payment_method" text NOT NULL,
  "transaction_ref" text NOT NULL UNIQUE,
  "status" text DEFAULT 'Paid' NOT NULL,
  "notes" text,
  "created_at" timestamp DEFAULT now() NOT NULL
);

ALTER TABLE "fee_payments" ADD COLUMN IF NOT EXISTS "paid_amount" integer DEFAULT 0 NOT NULL;

CREATE INDEX IF NOT EXISTS "idx_fees_student" ON "fee_payments" ("student_id");
CREATE INDEX IF NOT EXISTS "idx_fees_month" ON "fee_payments" ("billing_month");
CREATE INDEX IF NOT EXISTS "idx_fees_status" ON "fee_payments" ("status");

CREATE TABLE IF NOT EXISTS "complaints" (
  "id" serial PRIMARY KEY NOT NULL,
  "student_id" integer NOT NULL REFERENCES "students"("id") ON DELETE CASCADE,
  "room_id" integer REFERENCES "rooms"("id") ON DELETE SET NULL,
  "category" text NOT NULL,
  "title" text NOT NULL,
  "description" text NOT NULL,
  "priority" text DEFAULT 'Medium' NOT NULL,
  "status" text DEFAULT 'Pending' NOT NULL,
  "assigned_to" text,
  "resolution_notes" text,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_complaints_student" ON "complaints" ("student_id");
CREATE INDEX IF NOT EXISTS "idx_complaints_status" ON "complaints" ("status");

CREATE TABLE IF NOT EXISTS "visitors" (
  "id" serial PRIMARY KEY NOT NULL,
  "visitor_name" text NOT NULL,
  "visitor_phone" text NOT NULL,
  "student_id" integer NOT NULL REFERENCES "students"("id") ON DELETE CASCADE,
  "purpose" text NOT NULL,
  "entry_time" text NOT NULL,
  "exit_time" text,
  "approval_status" text DEFAULT 'Pending' NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_visitors_student" ON "visitors" ("student_id");

CREATE TABLE IF NOT EXISTS "attendance" (
  "id" serial PRIMARY KEY NOT NULL,
  "student_id" integer NOT NULL REFERENCES "students"("id") ON DELETE CASCADE,
  "date" text NOT NULL,
  "entry_time" text,
  "exit_time" text,
  "status" text DEFAULT 'Present' NOT NULL,
  "remarks" text,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_attendance_student" ON "attendance" ("student_id");
CREATE INDEX IF NOT EXISTS "idx_attendance_date" ON "attendance" ("date");

CREATE TABLE IF NOT EXISTS "notices" (
  "id" serial PRIMARY KEY NOT NULL,
  "title" text NOT NULL,
  "content" text NOT NULL,
  "category" text DEFAULT 'General' NOT NULL,
  "posted_by" text NOT NULL,
  "is_pinned" boolean DEFAULT false NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "mess_menu_meals" (
  "id" serial PRIMARY KEY NOT NULL,
  "day_of_week" text NOT NULL,
  "meal_type" text NOT NULL,
  "items" text NOT NULL,
  "serving_start" text NOT NULL,
  "serving_end" text NOT NULL,
  "dietary_note" text,
  "special_note" text,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_mess_menu_day" ON "mess_menu_meals" ("day_of_week");
CREATE INDEX IF NOT EXISTS "idx_mess_menu_meal_type" ON "mess_menu_meals" ("meal_type");

CREATE TABLE IF NOT EXISTS "meal_ratings" (
  "id" serial PRIMARY KEY NOT NULL,
  "meal_id" integer NOT NULL REFERENCES "mess_menu_meals"("id") ON DELETE CASCADE,
  "student_id" integer NOT NULL REFERENCES "students"("id") ON DELETE CASCADE,
  "rating_date" text NOT NULL,
  "rating" integer NOT NULL,
  "feedback" text,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_meal_ratings_meal" ON "meal_ratings" ("meal_id");
CREATE INDEX IF NOT EXISTS "idx_meal_ratings_student" ON "meal_ratings" ("student_id");

CREATE TABLE IF NOT EXISTS "lost_items" (
  "id" serial PRIMARY KEY NOT NULL,
  "student_id" integer NOT NULL REFERENCES "students"("id") ON DELETE CASCADE,
  "room_id" integer REFERENCES "rooms"("id") ON DELETE SET NULL,
  "item_name" text NOT NULL,
  "category" text NOT NULL,
  "description" text NOT NULL,
  "last_seen_location" text NOT NULL,
  "lost_date" text NOT NULL,
  "status" text DEFAULT 'Reported' NOT NULL,
  "found_location" text,
  "warden_remarks" text,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_lost_items_student" ON "lost_items" ("student_id");
CREATE INDEX IF NOT EXISTS "idx_lost_items_status" ON "lost_items" ("status");

CREATE TABLE IF NOT EXISTS "food_deliveries" (
  "id" serial PRIMARY KEY NOT NULL,
  "student_id" integer NOT NULL REFERENCES "students"("id") ON DELETE CASCADE,
  "room_id" integer REFERENCES "rooms"("id") ON DELETE SET NULL,
  "platform" text NOT NULL,
  "restaurant_name" text NOT NULL,
  "order_reference" text NOT NULL,
  "items_summary" text NOT NULL,
  "expected_time" text NOT NULL,
  "delivery_person_contact" text,
  "payment_mode" text DEFAULT 'Prepaid' NOT NULL,
  "delivery_instructions" text,
  "status" text DEFAULT 'Ordered' NOT NULL,
  "security_guard_name" text,
  "gate_received_at" text,
  "delivered_at" text,
  "security_notes" text,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_food_deliveries_student" ON "food_deliveries" ("student_id");
CREATE INDEX IF NOT EXISTS "idx_food_deliveries_status" ON "food_deliveries" ("status");
`;

const SEED_ROOMS_SQL = `
INSERT INTO "rooms" ("room_number", "building_block", "floor", "room_type", "total_capacity", "occupied_beds", "monthly_fee", "status")
VALUES
  ('A-101', 'Block A', 1, 'Double Sharing', 2, 0, 6500, 'Available'),
  ('A-102', 'Block A', 1, 'Double Sharing', 2, 0, 6500, 'Available'),
  ('A-103', 'Block A', 1, 'Triple Sharing', 3, 0, 5500, 'Available'),
  ('A-201', 'Block A', 2, 'Single Sharing', 1, 0, 8500, 'Available'),
  ('B-101', 'Block B', 1, 'Double Sharing', 2, 0, 6800, 'Available'),
  ('B-201', 'Block B', 2, 'Double Sharing', 2, 0, 6800, 'Available'),
  ('C-101', 'Block C', 1, 'Triple Sharing', 3, 0, 5600, 'Available'),
  ('C-102', 'Block C', 1, 'Four Sharing', 4, 0, 4800, 'Available')
ON CONFLICT ("room_number") DO NOTHING;
`;

const SEED_MESS_MENU_SQL = `
INSERT INTO "mess_menu_meals" ("day_of_week", "meal_type", "items", "serving_start", "serving_end", "dietary_note", "special_note")
VALUES
  ('Monday', 'Breakfast', 'Idli, Medu Vada, Sambar, Coconut Chutney, Tea & Coffee', '07:30 AM', '09:00 AM', 'Veg', NULL),
  ('Monday', 'Lunch', 'Chapati, Steamed Rice, Dal Tadka, Aloo Gobi, Curd, Pickle', '12:30 PM', '02:00 PM', 'Veg', NULL),
  ('Monday', 'Evening Snacks', 'Samosa, Mint Chutney, Masala Tea / Milk', '04:45 PM', '05:45 PM', 'Veg', NULL),
  ('Monday', 'Dinner', 'Phulka, Jeera Rice, Paneer Butter Masala, Dal Fry, Gulab Jamun', '07:30 PM', '09:00 PM', 'Veg', 'Weekly Sweet'),
  ('Tuesday', 'Breakfast', 'Masala Dosa, Sambar, Red Chutney, Boiled Eggs, Tea & Coffee', '07:30 AM', '09:00 AM', 'Veg / Egg', NULL),
  ('Tuesday', 'Lunch', 'Poori, White Rice, Rajma Masala, Cabbage Poriyal, Buttermilk', '12:30 PM', '02:00 PM', 'Veg', NULL),
  ('Tuesday', 'Evening Snacks', 'Veg Puff, Tomato Ketchup, Coffee / Tea', '04:45 PM', '05:45 PM', 'Veg', NULL),
  ('Tuesday', 'Dinner', 'Chapati, Steamed Rice, Mix Veg Curry, Rasam, Fryums', '07:30 PM', '09:00 PM', 'Veg', NULL),
  ('Wednesday', 'Breakfast', 'Poha, Jalebi, Sprouts Salad, Banana, Tea & Coffee', '07:30 AM', '09:00 AM', 'Veg', NULL),
  ('Wednesday', 'Lunch', 'Chapati, Veg Pulao, Chana Masala, Raita, Papad', '12:30 PM', '02:00 PM', 'Veg', NULL),
  ('Wednesday', 'Evening Snacks', 'Onion Pakoda, Green Chutney, Ginger Tea', '04:45 PM', '05:45 PM', 'Veg', NULL),
  ('Wednesday', 'Dinner', 'Butter Naan, Rice, Kadai Paneer / Chicken Curry, Ice Cream', '07:30 PM', '09:00 PM', 'Veg / Non-Veg', 'Midweek Special'),
  ('Thursday', 'Breakfast', 'Aloo Paratha, Curd, Pickle, Fresh Fruit, Tea & Coffee', '07:30 AM', '09:00 AM', 'Veg', NULL),
  ('Thursday', 'Lunch', 'Chapati, Rice, Sambar, Bhindi Fry, Curd', '12:30 PM', '02:00 PM', 'Veg', NULL),
  ('Thursday', 'Evening Snacks', 'Bhel Puri, Lemon Tea / Milk', '04:45 PM', '05:45 PM', 'Veg', NULL),
  ('Thursday', 'Dinner', 'Chapati, Tomato Rice, Dal Makhani, Aloo Matar, Salad', '07:30 PM', '09:00 PM', 'Veg', NULL),
  ('Friday', 'Breakfast', 'Upma, Kesari Bath, Coconut Chutney, Boiled Eggs, Tea & Coffee', '07:30 AM', '09:00 AM', 'Veg / Egg', NULL),
  ('Friday', 'Lunch', 'Chapati, Rice, Palak Dal, Soyabean Curry, Buttermilk', '12:30 PM', '02:00 PM', 'Veg', NULL),
  ('Friday', 'Evening Snacks', 'Bread Pakoda, Sweet Chutney, Tea / Coffee', '04:45 PM', '05:45 PM', 'Veg', NULL),
  ('Friday', 'Dinner', 'Fried Rice, Gobi Manchurian, Dal Soup, Fresh Fruit Custard', '07:30 PM', '09:00 PM', 'Veg', 'Friday Special'),
  ('Saturday', 'Breakfast', 'Set Dosa, Veg Sagu, Chutney, Tea & Coffee', '08:00 AM', '09:30 AM', 'Veg', NULL),
  ('Saturday', 'Lunch', 'Khichdi, Kadhi Pakoda, Aloo Jeera, Papad, Pickle', '12:30 PM', '02:00 PM', 'Veg', NULL),
  ('Saturday', 'Evening Snacks', 'Masala Corn, Cold Coffee / Tea', '04:45 PM', '05:45 PM', 'Veg', NULL),
  ('Saturday', 'Dinner', 'Chapati, Steamed Rice, Chole Masala, Green Salad, Kheer', '07:30 PM', '09:00 PM', 'Veg', NULL),
  ('Sunday', 'Breakfast', 'Chole Bhature, Pickled Onion, Lassi, Tea & Coffee', '08:00 AM', '09:45 AM', 'Veg', 'Sunday Brunch'),
  ('Sunday', 'Lunch', 'Hyderabadi Veg / Chicken Biryani, Mirchi Ka Salan, Raita', '12:30 PM', '02:30 PM', 'Veg / Non-Veg', 'Sunday Feast'),
  ('Sunday', 'Evening Snacks', 'Veg Sandwich, Fruit Juice / Tea', '04:45 PM', '05:45 PM', 'Veg', NULL),
  ('Sunday', 'Dinner', 'Phulka, Plain Rice, Dal Tadka, Matar Paneer, Halwa', '07:30 PM', '09:00 PM', 'Veg', NULL);
`;

const REQUIRED_TABLES = [
  'users',
  'user_sessions',
  'rooms',
  'students',
  'room_allocations',
  'fee_payments',
  'complaints',
  'visitors',
  'attendance',
  'notices',
  'mess_menu_meals',
  'meal_ratings',
  'lost_items',
  'food_deliveries',
];

async function initializeDatabaseOnce(): Promise<void> {
  if (!isDatabaseConfigured()) {
    return;
  }

  // First check whether all required tables and upgraded columns already exist
  // (safe for least-privilege Cloud SQL runtime users without schema DDL privileges)
  const [existingTablesRes, existingColsRes] = await Promise.all([
    pool.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`
    ),
    pool.query<{ table_name: string; column_name: string }>(
      `SELECT table_name, column_name
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND ((table_name = 'users' AND column_name = 'password_hash')
           OR (table_name = 'fee_payments' AND column_name = 'paid_amount'))`
    ),
  ]);
  const existingSet = new Set(existingTablesRes.rows.map((r) => r.table_name));
  const missingTables = REQUIRED_TABLES.filter((t) => !existingSet.has(t));
  const existingColSet = new Set(
    existingColsRes.rows.map((r) => `${r.table_name}.${r.column_name}`)
  );
  const missingUpgradedCols =
    !existingColSet.has('users.password_hash') || !existingColSet.has('fee_payments.paid_amount');

  if (missingTables.length > 0 || missingUpgradedCols) {
    // Only execute DDL on a fresh or older database (e.g., Vercel / Neon / Supabase)
    await pool.query(SCHEMA_SQL);
  }

  // Seed starter rooms & weekly mess menu only on a completely fresh database
  const [roomsCountRes, menuCountRes] = await Promise.all([
    pool.query<{ count: string }>('SELECT COUNT(*)::text AS count FROM "rooms"'),
    pool.query<{ count: string }>('SELECT COUNT(*)::text AS count FROM "mess_menu_meals"'),
  ]);

  if (Number(roomsCountRes.rows[0]?.count ?? 0) === 0) {
    await pool.query(SEED_ROOMS_SQL);
  }
  if (Number(menuCountRes.rows[0]?.count ?? 0) === 0) {
    await pool.query(SEED_MESS_MENU_SQL);
  }
}

export function ensureDatabaseReady(): Promise<void> {
  if (!global._dbInitPromise) {
    global._dbInitPromise = initializeDatabaseOnce().catch((err) => {
      // Allow retry on the next request if initialization failed transiently
      global._dbInitPromise = undefined;
      throw err;
    });
  }
  return global._dbInitPromise;
}
