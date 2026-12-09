import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { count, eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { students, users } from '../db/schema.ts';

const OWNER_ADMIN_EMAIL = 'samarthlaturkar652@gmail.com';

export interface AppUserRecord {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  role: 'ADMIN' | 'STUDENT';
  studentId: number | null;
}

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  appUser?: AppUserRecord;
}

export async function syncAppUser(decoded: DecodedIdToken): Promise<AppUserRecord> {
  const uid = decoded.uid;
  const email = (decoded.email || `${uid}@hostel.local`).toLowerCase();
  const fullName = decoded.name || email.split('@')[0];

  try {
    const existingByUid = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);

    let dbUser = existingByUid[0];

    if (!dbUser) {
      const [{ total }] = await db.select({ total: count() }).from(users);
      const isInitialAdmin =
        email === OWNER_ADMIN_EMAIL || Number(total) === 0;
      const assignedRole = isInitialAdmin ? 'ADMIN' : 'STUDENT';

      const inserted = await db
        .insert(users)
        .values({
          uid,
          email,
          fullName,
          role: assignedRole,
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: {
            email,
            fullName,
          },
        })
        .returning();
      dbUser = inserted[0];
    } else if (email === OWNER_ADMIN_EMAIL && dbUser.role !== 'ADMIN') {
      const updated = await db
        .update(users)
        .set({ role: 'ADMIN', fullName })
        .where(eq(users.id, dbUser.id))
        .returning();
      dbUser = updated[0];
    }

    // Link matching student record by email if present
    const matchedStudents = await db
      .select({ id: students.id, userId: students.userId })
      .from(students)
      .where(eq(students.email, email))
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
  } catch (error) {
    console.error('Database query failed during user sync:', error);
    throw new Error('Unable to synchronize user profile.', { cause: error });
  }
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

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Empty access token' });
  }

  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decodedToken;
    req.appUser = await syncAppUser(decodedToken);
    return next();
  } catch (error) {
    console.error('Authentication verification failed:', error);
    return res.status(401).json({ error: 'Unauthorized: Invalid or expired token' });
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
