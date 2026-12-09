import 'dotenv/config';
import http from 'http';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { requireAuth, requireAdmin, type AuthRequest } from './src/middleware/auth.ts';
import {
  allocateOrTransferRoom,
  BusinessError,
  checkoutAllocation,
  createAttendance,
  createComplaint,
  createFeePayment,
  createNotice,
  createRoom,
  createStudent,
  createVisitor,
  deleteNotice,
  deleteRoom,
  deleteStudent,
  getAdminDashboardSummary,
  getStudentPortalSummary,
  listAllocations,
  listAttendance,
  listComplaints,
  listFeePayments,
  listNotices,
  listRooms,
  listStudents,
  listVisitors,
  updateComplaint,
  updateFeePaymentStatus,
  updateRoom,
  updateStudent,
  updateVisitor,
} from './src/server/hostelService.ts';
import { generateHostelAssistantReply } from './src/server/gemini.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '1mb' }));

// Security headers (iframe-compatible)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Validation schemas
const studentSchema = z.object({
  fullName: z.string().min(2).max(120),
  usn: z.string().min(3).max(40),
  email: z.string().email().max(150),
  phone: z.string().min(7).max(25),
  gender: z.enum(['Male', 'Female', 'Other']),
  department: z.string().min(2).max(100),
  semester: z.coerce.number().int().min(1).max(10),
  guardianName: z.string().min(2).max(120),
  guardianPhone: z.string().min(7).max(25),
  address: z.string().min(4).max(300),
  admissionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const roomSchema = z.object({
  roomNumber: z.string().min(1).max(30),
  buildingBlock: z.string().min(1).max(60),
  floor: z.coerce.number().int().min(0).max(30),
  roomType: z.enum(['Single Sharing', 'Double Sharing', 'Triple Sharing', 'Four Sharing']),
  totalCapacity: z.coerce.number().int().min(1).max(8),
  monthlyFee: z.coerce.number().int().min(500).max(500000),
  status: z.enum(['Available', 'Partially Occupied', 'Full', 'Maintenance']).optional(),
});

const allocationSchema = z.object({
  studentId: z.coerce.number().int().positive(),
  roomId: z.coerce.number().int().positive(),
  checkInDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  remarks: z.string().max(250).optional(),
});

const feePaymentSchema = z.object({
  studentId: z.coerce.number().int().positive(),
  billingMonth: z.string().regex(/^\d{4}-\d{2}$/),
  amount: z.coerce.number().int().positive().max(500000),
  paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  paymentMethod: z.enum(['UPI', 'Net Banking', 'Debit/Credit Card', 'Cash', 'Bank Transfer']),
  transactionRef: z.string().max(80).optional(),
  status: z.enum(['Paid', 'Pending', 'Partial']),
  notes: z.string().max(300).optional(),
});

const complaintCreateSchema = z.object({
  studentId: z.coerce.number().int().positive().optional(),
  category: z.enum([
    'Electricity',
    'Water supply',
    'Cleaning',
    'Internet',
    'Room maintenance',
    'Food',
    'Other',
  ]),
  title: z.string().min(3).max(160),
  description: z.string().min(5).max(1000),
  priority: z.enum(['Low', 'Medium', 'High']).default('Medium'),
});

const complaintUpdateSchema = z.object({
  status: z.enum(['Pending', 'In Progress', 'Resolved']),
  assignedTo: z.string().max(120).nullable().optional(),
  resolutionNotes: z.string().max(1000).nullable().optional(),
});

const visitorCreateSchema = z.object({
  visitorName: z.string().min(2).max(120),
  visitorPhone: z.string().min(7).max(25),
  studentId: z.coerce.number().int().positive(),
  purpose: z.string().min(2).max(250),
  entryTime: z.string().min(5).max(40),
  approvalStatus: z.enum(['Pending', 'Approved', 'Rejected', 'Checked Out']).optional(),
});

const visitorUpdateSchema = z.object({
  approvalStatus: z.enum(['Pending', 'Approved', 'Rejected', 'Checked Out']),
  exitTime: z.string().max(40).nullable().optional(),
});

const attendanceSchema = z.object({
  studentId: z.coerce.number().int().positive(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  entryTime: z.string().max(20).nullable().optional(),
  exitTime: z.string().max(20).nullable().optional(),
  status: z.enum(['Present', 'Out on Pass', 'Late Entry', 'Absent']),
  remarks: z.string().max(250).nullable().optional(),
});

const noticeSchema = z.object({
  title: z.string().min(3).max(160),
  content: z.string().min(5).max(2000),
  category: z.enum(['General', 'Maintenance', 'Fee Reminder', 'Mess & Dining', 'Security']),
  isPinned: z.boolean().default(false),
});

const chatSchema = z.object({
  message: z.string().min(1).max(2000),
  mode: z.enum(['ADMIN', 'STUDENT']).optional(),
  previewStudentId: z.coerce.number().int().positive().optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'model']),
        text: z.string().max(4000),
      })
    )
    .max(30)
    .default([]),
});

function parseId(raw: string | string[] | undefined): number {
  const str = Array.isArray(raw) ? raw[0] : raw;
  const parsed = Number(str);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new BusinessError('Invalid resource ID.', 400);
  }
  return parsed;
}

function handleError(res: Response, error: unknown) {
  if (error instanceof z.ZodError) {
    const firstIssue = error.issues[0];
    return res.status(400).json({
      error: `Validation failed (${firstIssue?.path.join('.') || 'input'}): ${firstIssue?.message}`,
    });
  }
  if (error instanceof BusinessError) {
    return res.status(error.statusCode).json({ error: error.message });
  }
  console.error('Unhandled API error:', error);
  const message = error instanceof Error ? error.message : 'Internal server error';
  return res.status(500).json({ error: message });
}

// ---------- AUTH PROFILE ----------
app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
  res.json(req.appUser);
});

// ---------- ADMIN DASHBOARD ----------
app.get('/api/dashboard/admin', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const summary = await getAdminDashboardSummary();
    res.json(summary);
  } catch (error) {
    handleError(res, error);
  }
});

// ---------- STUDENTS ----------
app.get('/api/students', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const data = await listStudents();
    res.json(data);
  } catch (error) {
    handleError(res, error);
  }
});

app.post('/api/students', requireAuth, requireAdmin, async (req, res) => {
  try {
    const parsed = studentSchema.parse(req.body);
    const created = await createStudent(parsed);
    res.status(201).json(created);
  } catch (error) {
    handleError(res, error);
  }
});

app.put('/api/students/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    const parsed = studentSchema.parse(req.body);
    const updated = await updateStudent(id, parsed);
    res.json(updated);
  } catch (error) {
    handleError(res, error);
  }
});

app.delete('/api/students/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    const result = await deleteStudent(id);
    res.json(result);
  } catch (error) {
    handleError(res, error);
  }
});

// ---------- ROOMS ----------
app.get('/api/rooms', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const data = await listRooms();
    res.json(data);
  } catch (error) {
    handleError(res, error);
  }
});

app.post('/api/rooms', requireAuth, requireAdmin, async (req, res) => {
  try {
    const parsed = roomSchema.parse(req.body);
    const created = await createRoom(parsed);
    res.status(201).json(created);
  } catch (error) {
    handleError(res, error);
  }
});

app.put('/api/rooms/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    const parsed = roomSchema.parse(req.body);
    const updated = await updateRoom(id, {
      ...parsed,
      status: parsed.status ?? 'Available',
    });
    res.json(updated);
  } catch (error) {
    handleError(res, error);
  }
});

app.delete('/api/rooms/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    const result = await deleteRoom(id);
    res.json(result);
  } catch (error) {
    handleError(res, error);
  }
});

// ---------- ROOM ALLOCATIONS ----------
app.get('/api/allocations', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const data = await listAllocations();
    res.json(data);
  } catch (error) {
    handleError(res, error);
  }
});

app.post('/api/allocations', requireAuth, requireAdmin, async (req, res) => {
  try {
    const parsed = allocationSchema.parse(req.body);
    const created = await allocateOrTransferRoom(parsed);
    res.status(201).json(created);
  } catch (error) {
    handleError(res, error);
  }
});

app.post('/api/allocations/:id/checkout', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    const checkOutDate = z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .parse(req.body.checkOutDate || new Date().toISOString().slice(0, 10));
    const result = await checkoutAllocation(id, checkOutDate);
    res.json(result);
  } catch (error) {
    handleError(res, error);
  }
});

// ---------- FEES ----------
app.get('/api/fees', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const data = await listFeePayments();
    res.json(data);
  } catch (error) {
    handleError(res, error);
  }
});

app.post('/api/fees', requireAuth, requireAdmin, async (req, res) => {
  try {
    const parsed = feePaymentSchema.parse(req.body);
    const created = await createFeePayment(parsed);
    res.status(201).json(created);
  } catch (error) {
    handleError(res, error);
  }
});

app.patch('/api/fees/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    const parsed = z
      .object({
        status: z.enum(['Paid', 'Pending', 'Partial']),
        paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        paymentMethod: z
          .enum(['UPI', 'Net Banking', 'Debit/Credit Card', 'Cash', 'Bank Transfer'])
          .optional(),
        notes: z.string().max(300).optional(),
      })
      .parse(req.body);
    const updated = await updateFeePaymentStatus(id, parsed);
    res.json(updated);
  } catch (error) {
    handleError(res, error);
  }
});

// ---------- COMPLAINTS ----------
app.get('/api/complaints', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const data = await listComplaints();
    res.json(data);
  } catch (error) {
    handleError(res, error);
  }
});

app.post('/api/complaints', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = complaintCreateSchema.parse(req.body);
    const isAdmin = req.appUser?.role === 'ADMIN';
    // Strict ownership enforcement: students can ONLY file complaints for their own studentId
    const targetStudentId = isAdmin
      ? parsed.studentId ?? req.appUser?.studentId
      : req.appUser?.studentId;

    if (!targetStudentId) {
      return res.status(400).json({
        error: 'No student profile is linked to this account yet. Please contact the hostel warden.',
      });
    }

    const created = await createComplaint({
      studentId: targetStudentId,
      category: parsed.category,
      title: parsed.title,
      description: parsed.description,
      priority: parsed.priority,
    });
    res.status(201).json(created);
  } catch (error) {
    handleError(res, error);
  }
});

app.patch('/api/complaints/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    const parsed = complaintUpdateSchema.parse(req.body);
    const updated = await updateComplaint(id, parsed);
    res.json(updated);
  } catch (error) {
    handleError(res, error);
  }
});

// ---------- VISITORS ----------
app.get('/api/visitors', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const data = await listVisitors();
    res.json(data);
  } catch (error) {
    handleError(res, error);
  }
});

app.post('/api/visitors', requireAuth, requireAdmin, async (req, res) => {
  try {
    const parsed = visitorCreateSchema.parse(req.body);
    const created = await createVisitor(parsed);
    res.status(201).json(created);
  } catch (error) {
    handleError(res, error);
  }
});

app.patch('/api/visitors/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    const parsed = visitorUpdateSchema.parse(req.body);
    const updated = await updateVisitor(id, parsed);
    res.json(updated);
  } catch (error) {
    handleError(res, error);
  }
});

// ---------- ATTENDANCE ----------
app.get('/api/attendance', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const data = await listAttendance();
    res.json(data);
  } catch (error) {
    handleError(res, error);
  }
});

app.post('/api/attendance', requireAuth, requireAdmin, async (req, res) => {
  try {
    const parsed = attendanceSchema.parse(req.body);
    const created = await createAttendance(parsed);
    res.status(201).json(created);
  } catch (error) {
    handleError(res, error);
  }
});

// ---------- NOTICES ----------
app.get('/api/notices', requireAuth, async (_req, res) => {
  try {
    const data = await listNotices();
    res.json(data);
  } catch (error) {
    handleError(res, error);
  }
});

app.post('/api/notices', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const parsed = noticeSchema.parse(req.body);
    const created = await createNotice({
      ...parsed,
      postedBy: req.appUser?.fullName || 'Chief Warden Office',
    });
    res.status(201).json(created);
  } catch (error) {
    handleError(res, error);
  }
});

app.delete('/api/notices/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    const result = await deleteNotice(id);
    res.json(result);
  } catch (error) {
    handleError(res, error);
  }
});

// ---------- STUDENT PORTAL ----------
app.get('/api/student-portal/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const isAdmin = req.appUser?.role === 'ADMIN';
    let targetStudentId = req.appUser?.studentId ?? null;

    if (isAdmin && req.query.previewStudentId) {
      const parsedPreview = Number(req.query.previewStudentId);
      if (Number.isInteger(parsedPreview) && parsedPreview > 0) {
        targetStudentId = parsedPreview;
      }
    }

    const portalData = await getStudentPortalSummary(targetStudentId, isAdmin);
    res.json(portalData);
  } catch (error) {
    handleError(res, error);
  }
});

// ---------- GEMINI MULTI-TURN CHATBOT ----------
app.post('/api/chat', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = chatSchema.parse(req.body);
    const isAdmin = req.appUser?.role === 'ADMIN';
    const effectiveRole: 'ADMIN' | 'STUDENT' =
      isAdmin && parsed.mode === 'STUDENT' ? 'STUDENT' : isAdmin ? 'ADMIN' : 'STUDENT';

    let contextSummary = '';
    if (effectiveRole === 'ADMIN') {
      const dash = await getAdminDashboardSummary();
      const k = dash.kpis;
      contextSummary = `Total Students: ${k.totalStudents} | Total Rooms: ${k.totalRooms} (${k.occupiedRooms} occupied, ${k.availableRooms} with available beds) | Bed Utilization: ${k.occupiedBeds}/${k.totalCapacity} | Collected Fees: ₹${k.totalFeeCollected.toLocaleString('en-IN')} | Pending Fees: ₹${k.pendingFees.toLocaleString('en-IN')} | Active Complaints: ${k.activeComplaints} | Active/Pending Visitors: ${k.visitorsToday}.
Block Occupancy: ${dash.occupancyByBlock.map((b) => `${b.block}: ${b.occupied}/${b.capacity} beds`).join('; ')}.
Open Complaints: ${dash.recentComplaints
        .filter((c) => c.status !== 'Resolved')
        .map((c) => `#${c.id} [${c.category} - ${c.status}] ${c.title} (${c.roomNumber || 'Unassigned'})`)
        .join('; ') || 'None'}.`;
    } else {
      const targetStudentId =
        isAdmin && parsed.previewStudentId
          ? parsed.previewStudentId
          : req.appUser?.studentId ?? null;
      const portal = await getStudentPortalSummary(targetStudentId, isAdmin);
      if (portal.student) {
        contextSummary = `Resident: ${portal.student.fullName} (USN: ${portal.student.usn}, Dept: ${portal.student.department}, Sem: ${portal.student.semester}).
Allocated Room: ${portal.room ? `${portal.room.roomNumber} (${portal.room.buildingBlock}, Floor ${portal.room.floor}, ${portal.room.roomType}, Monthly Fee ₹${portal.room.monthlyFee})` : 'Not allocated yet'}.
Fee Summary: Total Paid ₹${portal.feeSummary.totalPaid}, Pending Dues ₹${portal.feeSummary.pendingAmount}.
Open Complaints: ${portal.complaints.filter((c) => c.status !== 'Resolved').map((c) => `[${c.status}] ${c.category}: ${c.title}`).join('; ') || 'None'}.
Latest Notices: ${portal.notices.slice(0, 3).map((n) => `${n.title}: ${n.content}`).join(' | ')}.`;
      } else {
        contextSummary = `Signed-in user has no linked student hostel record yet. Latest notices: ${portal.notices
          .slice(0, 3)
          .map((n) => n.title)
          .join('; ')}.`;
      }
    }

    const reply = await generateHostelAssistantReply({
      message: parsed.message,
      history: parsed.history,
      role: effectiveRole,
      userName: req.appUser?.fullName || 'User',
      contextSummary,
    });

    res.json({ reply });
  } catch (error) {
    handleError(res, error);
  }
});

// Global error fallback
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  handleError(res, err);
});

async function startServer() {
  const PORT = 3000;
  const isProd = process.env.NODE_ENV === 'production';
  const httpServer = http.createServer(app);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: !hmrDisabled,
        ws: { server: httpServer },
      },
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

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Crestview Hostel Management System running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
