import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import { and, eq, gt, isNotNull, lt } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { students, userSessions, users } from '../db/schema.ts';
import { BusinessError } from '../server/hostelService.ts';

const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const LOGIN_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_LOGIN_ATTEMPTS = 15;

// In-memory rate limiter for failed login attempts
const failedLoginAttempts = new Map<string, { count: number; resetAt: number }>();

export interface AppUserRecord {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  role: 'ADMIN' | 'STUDENT';
  studentId: number | null;
}

export interface AuthRequest extends Request {
  appUser?: AppUserRecord;
  sessionTokenHash?: string;
}

function getEnvAdminPasscode(): string {
  return (process.env.ADMIN_PASSCODE || '').trim();
}

function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function checkRateLimit(key: string): void {
  const now = Date.now();
  const entry = failedLoginAttempts.get(key);
  if (!entry) return;
  if (now > entry.resetAt) {
    failedLoginAttempts.delete(key);
    return;
  }
  if (entry.count >= MAX_LOGIN_ATTEMPTS) {
    throw new BusinessError(
      'Too many failed sign-in attempts. Please wait a few minutes and try again.',
      429
    );
  }
}

function recordFailedAttempt(key: string): void {
  const now = Date.now();
  const entry = failedLoginAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    failedLoginAttempts.set(key, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function clearFailedAttempts(key: string): void {
  failedLoginAttempts.delete(key);
}

async function resolveAppUserRecord(dbUser: {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  role: string;
}): Promise<AppUserRecord> {
  const matchedStudents = await db
    .select({ id: students.id, userId: students.userId })
    .from(students)
    .where(eq(students.email, dbUser.email.toLowerCase()))
    .limit(1);

  let linkedStudentId: number | null = null;
  if (matchedStudents[0]) {
    linkedStudentId = matchedStudents[0].id;
    if (matchedStudents[0].userId !== dbUser.id) {
      await db
        .update(students)
        .set({ userId: dbUser.id })
        .where(eq(students.id, matchedStudents[0].id));
    }
  }

  return {
    id: dbUser.id,
    uid: dbUser.uid,
    email: dbUser.email,
    fullName: dbUser.fullName,
    role: dbUser.role === 'ADMIN' ? 'ADMIN' : 'STUDENT',
    studentId: linkedStudentId,
  };
}

async function createSessionForUser(userId: number): Promise<string> {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

  // Opportunistically prune expired sessions
  await db.delete(userSessions).where(lt(userSessions.expiresAt, new Date()));

  await db.insert(userSessions).values({
    userId,
    tokenHash,
    expiresAt,
  });

  return rawToken;
}

export async function getAuthBootstrapStatus(): Promise<{
  needsAdminSetup: boolean;
}> {
  if (getEnvAdminPasscode().length > 0) {
    return { needsAdminSetup: false };
  }
  const claimedAdmins = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.role, 'ADMIN'), isNotNull(users.passwordHash)))
    .limit(1);

  return { needsAdminSetup: claimedAdmins.length === 0 };
}

export async function setupInitialAdmin(input: {
  fullName: string;
  email: string;
  password: string;
}): Promise<{ token: string; user: AppUserRecord }> {
  if (getEnvAdminPasscode().length > 0) {
    throw new BusinessError(
      'Administrator access is already configured via server settings. Please sign in.',
      403
    );
  }

  const normalizedEmail = input.email.trim().toLowerCase();
  const cleanName = input.fullName.trim();
  const passwordHash = hashPassword(input.password);

  const adminRow = await db.transaction(async (tx) => {
    const claimedAdmins = await tx
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.role, 'ADMIN'), isNotNull(users.passwordHash)))
      .limit(1);

    if (claimedAdmins.length > 0) {
      throw new BusinessError(
        'An administrator account is already set up. Please sign in with your email and password.',
        403
      );
    }

    const existingByEmail = await tx
      .select()
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    if (existingByEmail[0]) {
      const [updated] = await tx
        .update(users)
        .set({
          fullName: cleanName,
          passwordHash,
          role: 'ADMIN',
        })
        .where(eq(users.id, existingByEmail[0].id))
        .returning();
      return updated;
    }

    const [created] = await tx
      .insert(users)
      .values({
        uid: `local-${crypto.randomUUID()}`,
        email: normalizedEmail,
        fullName: cleanName,
        passwordHash,
        role: 'ADMIN',
      })
      .returning();
    return created;
  });

  const token = await createSessionForUser(adminRow.id);
  const user = await resolveAppUserRecord(adminRow);
  return { token, user };
}

export async function loginWithEmailPassword(input: {
  email: string;
  password: string;
  clientKey: string;
}): Promise<{ token: string; user: AppUserRecord }> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const rateKey = `${input.clientKey}:${normalizedEmail}`;
  checkRateLimit(rateKey);

  const [dbUser] = await db
    .select()
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  if (!dbUser) {
    // Perform dummy hash check to minimize timing differences
    crypto.scryptSync(input.password, '00000000000000000000000000000000', 64);
    recordFailedAttempt(rateKey);
    throw new BusinessError('Invalid email or password.', 401);
  }

  const envAdminPasscode = getEnvAdminPasscode();
  let isValid = false;

  if (dbUser.role === 'ADMIN' && envAdminPasscode.length > 0) {
    isValid = timingSafeStringEqual(input.password, envAdminPasscode);
  } else if (dbUser.passwordHash) {
    isValid = verifyPassword(input.password, dbUser.passwordHash);
  } else {
    recordFailedAttempt(rateKey);
    throw new BusinessError(
      'No password has been set for this account yet. Complete initial Admin Setup or create a student password.',
      401
    );
  }

  if (!isValid) {
    recordFailedAttempt(rateKey);
    throw new BusinessError('Invalid email or password.', 401);
  }

  clearFailedAttempts(rateKey);
  const token = await createSessionForUser(dbUser.id);
  const user = await resolveAppUserRecord(dbUser);
  return { token, user };
}

export async function registerStudentAccount(input: {
  fullName: string;
  email: string;
  password: string;
}): Promise<{ token: string; user: AppUserRecord }> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const cleanName = input.fullName.trim();

  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  if (existing.length > 0) {
    throw new BusinessError(
      'An account with this email already exists. Please sign in instead.',
      409
    );
  }

  const passwordHash = hashPassword(input.password);
  const [created] = await db
    .insert(users)
    .values({
      uid: `local-${crypto.randomUUID()}`,
      email: normalizedEmail,
      fullName: cleanName,
      passwordHash,
      role: 'STUDENT',
    })
    .returning();

  const token = await createSessionForUser(created.id);
  const user = await resolveAppUserRecord(created);
  return { token, user };
}

export async function revokeSession(tokenHash: string): Promise<void> {
  await db.delete(userSessions).where(eq(userSessions.tokenHash, tokenHash));
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing access token' });
  }

  const rawToken = authHeader.slice('Bearer '.length).trim();
  if (!rawToken) {
    return res.status(401).json({ error: 'Unauthorized: Empty access token' });
  }

  try {
    const tokenHash = hashToken(rawToken);
    const rows = await db
      .select({
        sessionId: userSessions.id,
        id: users.id,
        uid: users.uid,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
      })
      .from(userSessions)
      .innerJoin(users, eq(userSessions.userId, users.id))
      .where(
        and(
          eq(userSessions.tokenHash, tokenHash),
          gt(userSessions.expiresAt, new Date())
        )
      )
      .limit(1);

    if (!rows[0]) {
      return res.status(401).json({ error: 'Unauthorized: Session expired or invalid. Please sign in again.' });
    }

    req.sessionTokenHash = tokenHash;
    req.appUser = await resolveAppUserRecord(rows[0]);
    return next();
  } catch (error) {
    console.error('Session verification failed:', error);
    return res.status(401).json({ error: 'Unauthorized: Unable to verify session' });
  }
};

export const requireAdmin = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  if (!req.appUser || req.appUser.role !== 'ADMIN') {
    return res.status(403).json({
      error: 'Forbidden: Administrator privileges are required for this action.',
    });
  }
  return next();
};
