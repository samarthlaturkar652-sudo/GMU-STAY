import express, { type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { isDatabaseConfigured, pool } from '../db/index.ts';
import { ensureDatabaseReady } from '../db/init.ts';
import {
  getAuthBootstrapStatus,
  loginWithEmailPassword,
  registerStudentAccount,
  requireAdmin,
  requireAuth,
  revokeSession,
  setupInitialAdmin,
  type AuthRequest,
} from '../middleware/auth.ts';
import {
  allocateOrTransferRoom,
  BusinessError,
  cancelOwnFoodDelivery,
  checkoutAllocation,
  createAttendance,
  createComplaint,
  createFeePayment,
  createFoodDelivery,
  createLostItem,
  createMessMenuMeal,
  createNotice,
  createRoom,
  createStudent,
  createVisitor,
  deleteMessMenuMeal,
  deleteNotice,
  deleteRoom,
  deleteStudent,
  getAdminDashboardSummary,
  getStudentPortalSummary,
  listAllocations,
  listAttendance,
  listComplaints,
  listFeePayments,
  listFoodDeliveries,
  listLostItems,
  listMealRatings,
  listMessMenuMeals,
  listNotices,
  listRooms,
  listStudents,
  listVisitors,
  submitMealRating,
  updateComplaint,
  updateFeePaymentStatus,
  updateFoodDelivery,
  updateLostItem,
  updateMessMenuMeal,
  updateRoom,
  updateStudent,
  updateVisitor,
} from './hostelService.ts';
import { generateHostelAssistantReply } from './gemini.ts';

export const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

// Security headers (iframe-compatible)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Health check endpoint (works even before DB is configured so deployment issues are easy to diagnose)
app.get('/api/health', async (_req, res) => {
  if (!isDatabaseConfigured()) {
    return res.status(503).json({
      ok: false,
      database: 'not_configured',
      error:
        'Database is not configured. Add DATABASE_URL in Vercel Project Settings → Environment Variables and redeploy.',
    });
  }
  try {
    await ensureDatabaseReady();
    await pool.query('SELECT 1');
    return res.json({ ok: true, database: 'connected' });
  } catch (error) {
    console.error('Health check database error:', error);
    return res.status(503).json({
      ok: false,
      database: 'connection_failed',
      error: 'Unable to connect to PostgreSQL. Verify DATABASE_URL and database availability.',
    });
  }
});

// Ensure PostgreSQL is configured and schema is initialized before any /api/* route runs
app.use('/api', async (req, res, next) => {
  if (req.path === '/health') return next();
  if (!isDatabaseConfigured()) {
    return res.status(503).json({
      error:
        'Database is not connected yet. Add DATABASE_URL (PostgreSQL connection string) in your Vercel Environment Variables and redeploy.',
    });
  }
  try {
    await ensureDatabaseReady();
    return next();
  } catch (error) {
    console.error('Database initialization failed:', error);
    return res.status(503).json({
      error:
        'Could not connect to PostgreSQL database. Check your DATABASE_URL environment variable and redeploy.',
    });
  }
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

const studentCreateSchema = studentSchema.extend({
  initialFee: z
    .object({
      totalFee: z.coerce.number().int().min(0).max(500000),
      paidAmount: z.coerce.number().int().min(0).max(500000).default(0),
      billingMonth: z.string().regex(/^\d{4}-\d{2}$/).optional(),
      paymentMethod: z
        .enum(['UPI', 'Net Banking', 'Debit/Credit Card', 'Cash', 'Bank Transfer'])
        .optional(),
      notes: z.string().max(300).optional(),
    })
    .optional(),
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
  paidAmount: z.coerce.number().int().min(0).max(500000).optional(),
  paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  paymentMethod: z.enum(['UPI', 'Net Banking', 'Debit/Credit Card', 'Cash', 'Bank Transfer']),
  transactionRef: z.string().max(80).optional(),
  status: z.enum(['Paid', 'Pending', 'Partial']).optional(),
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

const messMenuSchema = z.object({
  dayOfWeek: z.enum([
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
    'Sunday',
  ]),
  mealType: z.enum(['Breakfast', 'Lunch', 'Evening Snacks', 'Dinner']),
  items: z.string().min(3).max(600),
  servingStart: z.string().min(3).max(25),
  servingEnd: z.string().min(3).max(25),
  dietaryNote: z.string().max(120).nullable().optional(),
  specialNote: z.string().max(160).nullable().optional(),
});

const mealRatingSchema = z.object({
  mealId: z.coerce.number().int().positive(),
  studentId: z.coerce.number().int().positive().optional(),
  rating: z.coerce.number().int().min(1).max(5),
  feedback: z.string().max(500).nullable().optional(),
  ratingDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

const lostItemCreateSchema = z.object({
  studentId: z.coerce.number().int().positive().optional(),
  itemName: z.string().min(2).max(140),
  category: z.enum([
    'Electronics',
    'ID / Documents',
    'Keys & Wallet',
    'Books & Stationery',
    'Clothing & Accessories',
    'Cash / Valuables',
    'Other',
  ]),
  description: z.string().min(4).max(1000),
  lastSeenLocation: z.string().min(2).max(200),
  lostDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const lostItemUpdateSchema = z.object({
  status: z.enum(['Reported', 'Searching', 'Found', 'Returned']),
  foundLocation: z.string().max(200).nullable().optional(),
  wardenRemarks: z.string().max(600).nullable().optional(),
});

const foodDeliveryCreateSchema = z.object({
  studentId: z.coerce.number().int().positive().optional(),
  platform: z.enum([
    'Swiggy',
    'Zomato',
    'Dominos',
    'Blinkit / Instamart',
    'Local Restaurant',
    'Other',
  ]),
  restaurantName: z.string().min(2).max(140),
  orderReference: z.string().min(2).max(60),
  itemsSummary: z.string().min(2).max(400),
  expectedTime: z.string().min(3).max(40),
  deliveryPersonContact: z.string().max(60).nullable().optional(),
  paymentMode: z.enum(['Prepaid', 'Cash on Delivery']).default('Prepaid'),
  deliveryInstructions: z.string().max(300).nullable().optional(),
});

const foodDeliveryUpdateSchema = z.object({
  status: z.enum([
    'Ordered',
    'Arrived at Gate',
    'Out for Room Delivery',
    'Delivered to Room',
    'Cancelled',
  ]),
  securityGuardName: z.string().max(120).nullable().optional(),
  gateReceivedAt: z.string().max(40).nullable().optional(),
  deliveredAt: z.string().max(40).nullable().optional(),
  securityNotes: z.string().max(500).nullable().optional(),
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

const loginSchema = z.object({
  email: z.string().email().max(150),
  password: z.string().min(1).max(128),
});

const registerSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email().max(150),
  password: z.string().min(8, 'Password must be at least 8 characters long.').max(128),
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

// ---------- AUTHENTICATION ----------
app.get('/api/auth/bootstrap-status', async (_req, res) => {
  try {
    const status = await getAuthBootstrapStatus();
    res.json(status);
  } catch (error) {
    handleError(res, error);
  }
});

app.post('/api/auth/setup-admin', async (req, res) => {
  try {
    const parsed = registerSchema.parse(req.body);
    const result = await setupInitialAdmin(parsed);
    res.status(201).json(result);
  } catch (error) {
    handleError(res, error);
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const parsed = loginSchema.parse(req.body);
    const clientKey =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0]?.trim()
        : req.ip) || 'unknown';
    const result = await loginWithEmailPassword({
      email: parsed.email,
      password: parsed.password,
      clientKey,
    });
    res.json(result);
  } catch (error) {
    handleError(res, error);
  }
});

app.post('/api/auth/register', async (req, res) => {
  try {
    const parsed = registerSchema.parse(req.body);
    const result = await registerStudentAccount(parsed);
    res.status(201).json(result);
  } catch (error) {
    handleError(res, error);
  }
});

app.post('/api/auth/logout', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (req.sessionTokenHash) {
      await revokeSession(req.sessionTokenHash);
    }
    res.json({ loggedOut: true });
  } catch (error) {
    handleError(res, error);
  }
});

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
    const parsed = studentCreateSchema.parse(req.body);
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
        status: z.enum(['Paid', 'Pending', 'Partial']).optional(),
        amount: z.coerce.number().int().positive().max(500000).optional(),
        paidAmount: z.coerce.number().int().min(0).max(500000).optional(),
        additionalPaidAmount: z.coerce.number().int().min(0).max(500000).optional(),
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

// ---------- MESS MENU & FOOD RATINGS ----------
app.get('/api/mess-menu', requireAuth, async (req: AuthRequest, res) => {
  try {
    const data = await listMessMenuMeals(req.appUser?.studentId ?? null);
    res.json(data);
  } catch (error) {
    handleError(res, error);
  }
});

app.post('/api/mess-menu', requireAuth, requireAdmin, async (req, res) => {
  try {
    const parsed = messMenuSchema.parse(req.body);
    const created = await createMessMenuMeal(parsed);
    res.status(201).json(created);
  } catch (error) {
    handleError(res, error);
  }
});

app.put('/api/mess-menu/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    const parsed = messMenuSchema.parse(req.body);
    const updated = await updateMessMenuMeal(id, parsed);
    res.json(updated);
  } catch (error) {
    handleError(res, error);
  }
});

app.delete('/api/mess-menu/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    const result = await deleteMessMenuMeal(id);
    res.json(result);
  } catch (error) {
    handleError(res, error);
  }
});

app.get('/api/mess-menu/ratings', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const data = await listMealRatings();
    res.json(data);
  } catch (error) {
    handleError(res, error);
  }
});

app.post('/api/mess-menu/ratings', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = mealRatingSchema.parse(req.body);
    const isAdmin = req.appUser?.role === 'ADMIN';
    const targetStudentId = isAdmin
      ? parsed.studentId ?? req.appUser?.studentId
      : req.appUser?.studentId;

    if (!targetStudentId) {
      return res.status(400).json({
        error: 'No student profile is linked to this account yet. Please contact the hostel warden.',
      });
    }

    const created = await submitMealRating({
      mealId: parsed.mealId,
      studentId: targetStudentId,
      rating: parsed.rating,
      feedback: parsed.feedback,
      ratingDate: parsed.ratingDate || new Date().toISOString().slice(0, 10),
    });
    res.status(201).json(created);
  } catch (error) {
    handleError(res, error);
  }
});

// ---------- LOST ITEMS (ROOM / HOSTEL LOST & FOUND) ----------
app.get('/api/lost-items', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const data = await listLostItems();
    res.json(data);
  } catch (error) {
    handleError(res, error);
  }
});

app.post('/api/lost-items', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = lostItemCreateSchema.parse(req.body);
    const isAdmin = req.appUser?.role === 'ADMIN';
    const targetStudentId = isAdmin
      ? parsed.studentId ?? req.appUser?.studentId
      : req.appUser?.studentId;

    if (!targetStudentId) {
      return res.status(400).json({
        error: 'No student profile is linked to this account yet. Please contact the hostel warden.',
      });
    }

    const created = await createLostItem({
      studentId: targetStudentId,
      itemName: parsed.itemName,
      category: parsed.category,
      description: parsed.description,
      lastSeenLocation: parsed.lastSeenLocation,
      lostDate: parsed.lostDate,
    });
    res.status(201).json(created);
  } catch (error) {
    handleError(res, error);
  }
});

app.patch('/api/lost-items/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    const parsed = lostItemUpdateSchema.parse(req.body);
    const updated = await updateLostItem(id, parsed);
    res.json(updated);
  } catch (error) {
    handleError(res, error);
  }
});

// ---------- FOOD DELIVERIES (SECURITY GATE TO ROOM DELIVERY) ----------
app.get('/api/food-deliveries', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const data = await listFoodDeliveries();
    res.json(data);
  } catch (error) {
    handleError(res, error);
  }
});

app.post('/api/food-deliveries', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = foodDeliveryCreateSchema.parse(req.body);
    const isAdmin = req.appUser?.role === 'ADMIN';
    const targetStudentId = isAdmin
      ? parsed.studentId ?? req.appUser?.studentId
      : req.appUser?.studentId;

    if (!targetStudentId) {
      return res.status(400).json({
        error: 'No student profile is linked to this account yet. Please contact the hostel warden.',
      });
    }

    const created = await createFoodDelivery({
      studentId: targetStudentId,
      platform: parsed.platform,
      restaurantName: parsed.restaurantName,
      orderReference: parsed.orderReference,
      itemsSummary: parsed.itemsSummary,
      expectedTime: parsed.expectedTime,
      deliveryPersonContact: parsed.deliveryPersonContact,
      paymentMode: parsed.paymentMode,
      deliveryInstructions: parsed.deliveryInstructions,
    });
    res.status(201).json(created);
  } catch (error) {
    handleError(res, error);
  }
});

app.patch('/api/food-deliveries/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    const parsed = foodDeliveryUpdateSchema.parse(req.body);
    const updated = await updateFoodDelivery(id, parsed);
    res.json(updated);
  } catch (error) {
    handleError(res, error);
  }
});

app.patch('/api/food-deliveries/:id/cancel', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = parseId(req.params.id);
    const isAdmin = req.appUser?.role === 'ADMIN';
    const targetStudentId = isAdmin
      ? req.body?.studentId
        ? Number(req.body.studentId)
        : req.appUser?.studentId
      : req.appUser?.studentId;

    if (!targetStudentId) {
      return res.status(400).json({ error: 'Student profile is required to cancel an order.' });
    }
    const updated = await cancelOwnFoodDelivery(id, targetStudentId);
    res.json(updated);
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

    const weekdayNames = [
      'Sunday',
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
    ];
    const todayWeekday = weekdayNames[new Date().getDay()] || 'Monday';

    let contextSummary = '';
    if (effectiveRole === 'ADMIN') {
      const [dash, allMenu, allLost, allDeliveries] = await Promise.all([
        getAdminDashboardSummary(),
        listMessMenuMeals(null),
        listLostItems(),
        listFoodDeliveries(),
      ]);
      const k = dash.kpis;
      const todayMenu = allMenu
        .filter((m) => m.dayOfWeek === todayWeekday)
        .map((m) => `${m.mealType} (${m.servingStart}-${m.servingEnd}): ${m.items}`)
        .join(' | ');
      const openLost = allLost.filter((l) => l.status !== 'Returned').length;
      const activeDeliveries = allDeliveries.filter(
        (d) => d.status !== 'Delivered to Room' && d.status !== 'Cancelled'
      ).length;

      contextSummary = `Total Students: ${k.totalStudents} | Total Rooms: ${k.totalRooms} (${k.occupiedRooms} occupied, ${k.availableRooms} with available beds) | Bed Utilization: ${k.occupiedBeds}/${k.totalCapacity} | Collected Fees: ₹${k.totalFeeCollected.toLocaleString('en-IN')} | Pending Fees: ₹${k.pendingFees.toLocaleString('en-IN')} | Active Complaints: ${k.activeComplaints} | Active/Pending Visitors: ${k.visitorsToday} | Open Lost Item Reports: ${openLost} | Active Food Deliveries at Gate/En Route: ${activeDeliveries}.
Block Occupancy: ${dash.occupancyByBlock.map((b) => `${b.block}: ${b.occupied}/${b.capacity} beds`).join('; ')}.
Today's Mess Menu (${todayWeekday}): ${todayMenu || 'Not scheduled'}.
Open Complaints: ${
        dash.recentComplaints
          .filter((c) => c.status !== 'Resolved')
          .map(
            (c) =>
              `#${c.id} [${c.category} - ${c.status}] ${c.title} (${c.roomNumber || 'Unassigned'})`
          )
          .join('; ') || 'None'
      }.`;
    } else {
      const targetStudentId =
        isAdmin && parsed.previewStudentId
          ? parsed.previewStudentId
          : req.appUser?.studentId ?? null;
      const portal = await getStudentPortalSummary(targetStudentId, isAdmin);
      const todayMenu = portal.messMenu
        .filter((m) => m.dayOfWeek === todayWeekday)
        .map((m) => `${m.mealType} (${m.servingStart}-${m.servingEnd}): ${m.items}`)
        .join(' | ');
      if (portal.student) {
        contextSummary = `Resident: ${portal.student.fullName} (USN: ${portal.student.usn}, Dept: ${portal.student.department}, Sem: ${portal.student.semester}).
Allocated Room: ${portal.room ? `${portal.room.roomNumber} (${portal.room.buildingBlock}, Floor ${portal.room.floor}, ${portal.room.roomType}, Monthly Fee ₹${portal.room.monthlyFee})` : 'Not allocated yet'}.
Fee Summary: Total Fee Billed ₹${portal.feeSummary.totalBilled}, Total Paid ₹${portal.feeSummary.totalPaid}, Remaining Balance ₹${portal.feeSummary.pendingAmount}.
Today's Mess Menu (${todayWeekday}): ${todayMenu || 'Not scheduled'}.
My Active Food Deliveries: ${portal.foodDeliveries.filter((d) => d.status !== 'Delivered to Room' && d.status !== 'Cancelled').map((d) => `${d.platform} ${d.restaurantName} [${d.status}]`).join('; ') || 'None'}.
My Lost Item Reports: ${portal.lostItems.map((l) => `${l.itemName} [${l.status}]`).join('; ') || 'None'}.
Open Complaints: ${portal.complaints.filter((c) => c.status !== 'Resolved').map((c) => `[${c.status}] ${c.category}: ${c.title}`).join('; ') || 'None'}.
Latest Notices: ${portal.notices.slice(0, 3).map((n) => `${n.title}: ${n.content}`).join(' | ')}.`;
      } else {
        contextSummary = `Signed-in user has no linked student hostel record yet. Today's Mess Menu (${todayWeekday}): ${todayMenu || 'Not scheduled'}. Latest notices: ${portal.notices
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

// JSON 404 fallback for unknown /api/* routes
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Global error fallback
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  handleError(res, err);
});

export default app;
