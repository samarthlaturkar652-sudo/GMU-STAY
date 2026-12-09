# Crestview Hostel Management System

A complete, responsive full-stack **Hostel Management System** designed for college hostel administration and B.Tech Computer Science & Data Science demonstrations.

## Architecture Overview

### Live Web Application (Cloud SQL + Express + React)
- **Frontend**: React 19, Vite, TypeScript, Tailwind CSS, React Router DOM, Axios, Recharts, Lucide React
- **Backend Server**: Express (`server.ts`) with Zod validation, Firebase Admin JWT verification, and role-based access control (`ADMIN` / `STUDENT`)
- **Database**: Cloud SQL for **PostgreSQL** managed with **Drizzle ORM** (`src/db/schema.ts`, `src/db/index.ts`, `src/db/drizzle.config.ts`)
- **AI Assistant**: Multi-turn Gemini Hostel Assistant (`gemini-4-hydrogen` via server-side `/api/chat`)

### Local Java Spring Boot + MySQL Reference Package
For local Java + MySQL viva requirements, complete layered Spring Boot 3 (Java 17) source files and the `hostel_management` MySQL schema are included under `backend/` and `database/`.

---

## Project Folder Structure

```text
├── server.ts                           # Live Express API server + Vite middleware
├── src/
│   ├── db/
│   │   ├── schema.ts                   # Drizzle PostgreSQL relational schema (9 tables)
│   │   ├── index.ts                    # pg.Pool Object Method connection pool
│   │   └── drizzle.config.ts           # Drizzle Kit schema config
│   ├── lib/
│   │   ├── api.ts                      # Axios client with Bearer token interceptor
│   │   ├── firebase.ts                 # Firebase client auth initialization
│   │   └── firebase-admin.ts           # Firebase Admin token verification
│   ├── middleware/auth.ts              # Authentication & RBAC middleware
│   ├── server/
│   │   ├── hostelService.ts            # Transactional DB operations & business rules
│   │   └── gemini.ts                   # Multi-turn Gemini hostel assistant
│   ├── components/                     # Layout, ChatAssistant, reusable UI components
│   └── pages/
│       ├── LoginPage.tsx               # Split-screen institutional sign-in
│       ├── admin/                      # Dashboard, Students, Rooms, Allocations, Fees,
│       │                               # Complaints, Visitors, Attendance, Notices, Reports
│       └── student/                    # Dedicated Student Resident Portal
├── backend/                            # Java 17 Spring Boot layered reference backend
│   ├── pom.xml
│   └── src/main/java/com/hostel/
│       ├── HostelApplication.java
│       ├── entity/                     # BaseEntity, Student, Room, RoomAllocation, etc.
│       ├── repository/                 # Spring Data JPA repositories
│       ├── service/                    # Synchronized allocation & business services
│       ├── controller/                 # REST controllers
│       ├── dto/                        # Validated request/response DTOs
│       ├── security/                   # BCrypt + JWT security configuration
│       ├── config/                     # CORS configuration
│       └── exception/                  # Global @RestControllerAdvice exception handler
└── database/
    └── hostel_management_mysql.sql     # MySQL 8 DDL schema + sample records
```

---

## REST API Documentation

All `/api/*` endpoints require `Authorization: Bearer <token>`. Admin endpoints enforce `ADMIN` role (`403 Forbidden` for students).

| Module | Method & Endpoint | Role | Description |
| :--- | :--- | :--- | :--- |
| Auth | `GET /api/auth/me` | Authenticated | Verify token and return user profile + role |
| Dashboard | `GET /api/dashboard/admin` | Admin | KPIs, occupancy by block, monthly fee chart, recent lists |
| Students | `GET / POST /api/students` | Admin | List all students or register a new student |
| Students | `PUT / DELETE /api/students/:id` | Admin | Update student profile or delete record (releases bed) |
| Rooms | `GET / POST / PUT / DELETE /api/rooms` | Admin | Full room CRUD (blocks deletion of occupied rooms) |
| Allocations | `GET / POST /api/allocations` | Admin | View allocation ledger; allocate or transfer room atomically |
| Allocations | `POST /api/allocations/:id/checkout` | Admin | Check out resident and increment room available beds |
| Fees | `GET / POST /api/fees` | Admin | List fee ledger or record simulated payment |
| Fees | `PATCH /api/fees/:id` | Admin | Update payment status (e.g., Pending → Paid) |
| Complaints | `GET /api/complaints` | Admin | List all hostel maintenance complaints |
| Complaints | `POST /api/complaints` | Authenticated | Submit complaint (scoped to student's own profile) |
| Complaints | `PATCH /api/complaints/:id` | Admin | Assign staff, update status, and add resolution notes |
| Visitors | `GET / POST / PATCH /api/visitors` | Admin | Log visitors, approve/reject, record exit timestamp |
| Attendance | `GET / POST /api/attendance` | Admin | Record daily entry/exit attendance logs |
| Notices | `GET /api/notices` | Authenticated | View hostel circulars and pinned announcements |
| Notices | `POST / DELETE /api/notices` | Admin | Publish or delete hostel notices |
| Student Portal | `GET /api/student-portal/me` | Authenticated | Resident profile, room, fees, complaints, notices, attendance |
| Assistant | `POST /api/chat` | Authenticated | Multi-turn Gemini Hostel Assistant with live context |

---

## Running Locally (Windows PowerShell)

### 1. Run the React + Express Full-Stack App
```powershell
npm install
npm run dev
# Opens on http://localhost:3000
```

### 2. Run the Reference Java Spring Boot + MySQL Backend Separately
```powershell
# Step 1: Create MySQL database & import schema
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS hostel_management;"
Get-Content .\database\hostel_management_mysql.sql | mysql -u root -p hostel_management

# Step 2: Configure DB credentials via environment variables
$env:DB_USERNAME="root"
$env:DB_PASSWORD="your_mysql_password"
$env:JWT_SECRET="replace-with-32-char-random-secret-key"

# Step 3: Start Spring Boot on http://localhost:8080
cd backend
mvn spring-boot:run
```

---

## Test Cases for Project Viva

1. **Duplicate Student Prevention**: Attempt to register a student with an existing USN (`1CS22CD001`) or email → API returns `409 Conflict` and UI displays an error toast.
2. **Prevent Room Over-Allocation**: Allocate students until `occupiedBeds == totalCapacity` → Room disappears from available list and backend rejects manual allocation with `409 Conflict`.
3. **Room Transfer Atomicity**: Transfer an allocated student from Room `A-202` to `A-102` → Previous allocation becomes `Transferred` with check-out date, `A-202` gains 1 free bed, and `A-102` becomes `Full` in one transaction.
4. **Occupied Room Delete Protection**: Attempt to delete Room `A-101` (occupied) → Delete button is disabled and backend returns `409 Conflict`.
5. **Role-Based Access Control (RBAC)**: A `STUDENT` account calling `GET /api/students` or navigating to `/rooms` is blocked (`403 Forbidden` on API, redirected to `/student-portal` in UI).
6. **CSV Report Export**: Navigate to **Reports & CSV**, switch across all 6 report tabs, and click **Export Current Report (CSV)** → Downloads clean RFC-4180 CSV file.

---

## Project Demonstration Workflow

1. **Sign In**: Authenticate via Google Sign-In on the split-screen login portal.
2. **Admin Dashboard**: Walk through live KPI metrics, Room Occupancy by Block chart, and Monthly Fee Collection chart.
3. **Register & Allocate**: Add a new student in **Students**, then allocate an open bed in **Room Allocation** and verify real-time bed count updates in **Rooms**.
4. **Fees & Receipt**: Mark a pending fee payment as Paid in **Fee Management** and open the printable **Official Receipt**.
5. **Operations**: Log a visitor entry, approve & check them out; log an attendance entry; publish a pinned hostel notice.
6. **Student Portal Preview**: Click **Preview Student Portal** in the sidebar to demonstrate the resident view, submit a new maintenance complaint, then switch back to **Complaints** as Admin to assign a team and resolve it.
7. **Hostel Assistant**: Open **Hostel Assistant** in the top bar and ask multi-turn questions about live occupancy, pending dues, or drafting notices.
