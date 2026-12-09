-- Hostel Management System - MySQL 8 Relational Schema
CREATE DATABASE IF NOT EXISTS hostel_management;
USE hostel_management;

CREATE TABLE IF NOT EXISTS users (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  role ENUM('ADMIN', 'STUDENT') NOT NULL DEFAULT 'STUDENT',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS rooms (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  room_number VARCHAR(30) NOT NULL UNIQUE,
  building_block VARCHAR(60) NOT NULL,
  floor INT NOT NULL,
  room_type ENUM('Single Sharing', 'Double Sharing', 'Triple Sharing', 'Four Sharing') NOT NULL,
  total_capacity INT NOT NULL,
  occupied_beds INT NOT NULL DEFAULT 0,
  monthly_fee INT NOT NULL,
  status ENUM('Available', 'Partially Occupied', 'Full', 'Maintenance') NOT NULL DEFAULT 'Available',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_rooms_block (building_block),
  INDEX idx_rooms_status (status),
  CONSTRAINT chk_occupied_capacity CHECK (occupied_beds >= 0 AND occupied_beds <= total_capacity)
);

CREATE TABLE IF NOT EXISTS students (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NULL,
  full_name VARCHAR(120) NOT NULL,
  usn VARCHAR(40) NOT NULL UNIQUE,
  email VARCHAR(150) NOT NULL UNIQUE,
  phone VARCHAR(25) NOT NULL,
  gender ENUM('Male', 'Female', 'Other') NOT NULL,
  department VARCHAR(100) NOT NULL,
  semester INT NOT NULL,
  guardian_name VARCHAR(120) NOT NULL,
  guardian_phone VARCHAR(25) NOT NULL,
  address VARCHAR(300) NOT NULL,
  admission_date DATE NOT NULL,
  room_id BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_students_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_students_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE SET NULL,
  INDEX idx_students_dept (department)
);

CREATE TABLE IF NOT EXISTS room_allocations (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  student_id BIGINT NOT NULL,
  room_id BIGINT NOT NULL,
  check_in_date DATE NOT NULL,
  check_out_date DATE NULL,
  status ENUM('Active', 'Transferred', 'Checked Out') NOT NULL DEFAULT 'Active',
  remarks VARCHAR(255) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_alloc_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_alloc_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS fee_payments (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  student_id BIGINT NOT NULL,
  billing_month VARCHAR(7) NOT NULL,
  amount INT NOT NULL,
  payment_date DATE NOT NULL,
  payment_method VARCHAR(40) NOT NULL,
  transaction_ref VARCHAR(80) NOT NULL UNIQUE,
  status ENUM('Paid', 'Pending', 'Partial') NOT NULL DEFAULT 'Paid',
  notes VARCHAR(300) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_fees_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  INDEX idx_fees_month (billing_month)
);

CREATE TABLE IF NOT EXISTS complaints (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  student_id BIGINT NOT NULL,
  room_id BIGINT NULL,
  category VARCHAR(50) NOT NULL,
  title VARCHAR(160) NOT NULL,
  description TEXT NOT NULL,
  priority ENUM('Low', 'Medium', 'High') NOT NULL DEFAULT 'Medium',
  status ENUM('Pending', 'In Progress', 'Resolved') NOT NULL DEFAULT 'Pending',
  assigned_to VARCHAR(120) NULL,
  resolution_notes TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_complaints_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_complaints_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS visitors (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  visitor_name VARCHAR(120) NOT NULL,
  visitor_phone VARCHAR(25) NOT NULL,
  student_id BIGINT NOT NULL,
  purpose VARCHAR(250) NOT NULL,
  entry_time VARCHAR(40) NOT NULL,
  exit_time VARCHAR(40) NULL,
  approval_status ENUM('Pending', 'Approved', 'Rejected', 'Checked Out') NOT NULL DEFAULT 'Pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_visitors_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS attendance (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  student_id BIGINT NOT NULL,
  attendance_date DATE NOT NULL,
  entry_time VARCHAR(20) NULL,
  exit_time VARCHAR(20) NULL,
  status ENUM('Present', 'Out on Pass', 'Late Entry', 'Absent') NOT NULL DEFAULT 'Present',
  remarks VARCHAR(250) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_attendance_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  INDEX idx_attendance_date (attendance_date)
);

CREATE TABLE IF NOT EXISTS notices (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(160) NOT NULL,
  content TEXT NOT NULL,
  category VARCHAR(50) NOT NULL DEFAULT 'General',
  posted_by VARCHAR(120) NOT NULL,
  is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Sample Seed Records
INSERT IGNORE INTO rooms (room_number, building_block, floor, room_type, total_capacity, occupied_beds, monthly_fee, status)
VALUES
  ('A-101', 'Block A', 1, 'Single Sharing', 1, 1, 12000, 'Full'),
  ('A-102', 'Block A', 1, 'Single Sharing', 1, 0, 12000, 'Available'),
  ('A-201', 'Block A', 2, 'Double Sharing', 2, 1, 9500, 'Partially Occupied'),
  ('B-101', 'Block B', 1, 'Triple Sharing', 3, 1, 7800, 'Partially Occupied');

INSERT IGNORE INTO students (full_name, usn, email, phone, gender, department, semester, guardian_name, guardian_phone, address, admission_date, room_id)
VALUES
  ('Aarav Sharma', '1CS22CD001', 'aarav.sharma@college.edu', '+91 9845011201', 'Male', 'CS & Data Science', 7, 'Rajesh Sharma', '+91 9845099201', '42 Indiranagar, Bengaluru', '2026-07-15', (SELECT id FROM rooms WHERE room_number = 'A-101')),
  ('Ananya Kulkarni', '1CS22CD014', 'ananya.kulkarni@college.edu', '+91 9845011202', 'Female', 'CS & Data Science', 7, 'Prakash Kulkarni', '+91 9845099202', '18 Kothrud, Pune', '2026-07-16', (SELECT id FROM rooms WHERE room_number = 'A-201'));
