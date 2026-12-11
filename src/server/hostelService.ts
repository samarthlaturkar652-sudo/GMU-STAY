import { desc, eq, and } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  attendance,
  complaints,
  feePayments,
  foodDeliveries,
  lostItems,
  mealRatings,
  messMenuMeals,
  notices,
  roomAllocations,
  rooms,
  students,
  visitors,
} from '../db/schema.ts';

export class BusinessError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

function computeRoomStatus(
  occupiedBeds: number,
  totalCapacity: number,
  currentStatus?: string
): string {
  if (currentStatus === 'Maintenance' && occupiedBeds === 0) {
    return 'Maintenance';
  }
  if (occupiedBeds <= 0) return 'Available';
  if (occupiedBeds >= totalCapacity) return 'Full';
  return 'Partially Occupied';
}

function extractPgError(
  error: unknown
): { code?: string; constraint?: string; detail?: string } | null {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current && typeof current === 'object'; depth++) {
    const candidate = current as {
      code?: string;
      constraint?: string;
      detail?: string;
      cause?: unknown;
    };
    if (typeof candidate.code === 'string') {
      return candidate;
    }
    current = candidate.cause;
  }
  return null;
}

function wrapDbError(action: string, error: unknown): never {
  if (error instanceof BusinessError) {
    throw error;
  }
  const pgErr = extractPgError(error);
  if (pgErr?.code === '23505') {
    const constraint = (pgErr.constraint || '').toLowerCase();
    if (constraint.includes('usn')) {
      throw new BusinessError('A student with this USN / Registration Number already exists.', 409);
    }
    if (constraint.includes('email')) {
      throw new BusinessError('A student with this email address already exists.', 409);
    }
    if (constraint.includes('room_number')) {
      throw new BusinessError('A room with this room number already exists.', 409);
    }
    if (constraint.includes('transaction_ref')) {
      throw new BusinessError('A payment with this transaction reference already exists.', 409);
    }
    throw new BusinessError('A record with these unique details already exists.', 409);
  }
  if (pgErr?.code === '23503') {
    throw new BusinessError('Cannot complete operation because referenced records exist.', 409);
  }
  if (pgErr?.code === '22P02') {
    throw new BusinessError('Invalid input format provided.', 400);
  }
  console.error(`Database error during ${action}:`, error);
  throw new Error(`Unable to ${action}. Please try again later.`, { cause: error });
}

// ---------- ROOMS ----------
export async function listRooms() {
  try {
    const rows = await db.select().from(rooms).orderBy(rooms.buildingBlock, rooms.roomNumber);
    return rows.map((r) => ({
      ...r,
      availableBeds: Math.max(0, r.totalCapacity - r.occupiedBeds),
    }));
  } catch (error) {
    wrapDbError('fetch rooms', error);
  }
}

export async function createRoom(input: {
  roomNumber: string;
  buildingBlock: string;
  floor: number;
  roomType: string;
  totalCapacity: number;
  monthlyFee: number;
  status?: string;
}) {
  try {
    const initialStatus = input.status === 'Maintenance' ? 'Maintenance' : 'Available';
    const [created] = await db
      .insert(rooms)
      .values({
        roomNumber: input.roomNumber.trim().toUpperCase(),
        buildingBlock: input.buildingBlock.trim(),
        floor: input.floor,
        roomType: input.roomType,
        totalCapacity: input.totalCapacity,
        occupiedBeds: 0,
        monthlyFee: input.monthlyFee,
        status: initialStatus,
      })
      .returning();
    return { ...created, availableBeds: created.totalCapacity };
  } catch (error) {
    wrapDbError('create room', error);
  }
}

export async function updateRoom(
  id: number,
  input: {
    roomNumber: string;
    buildingBlock: string;
    floor: number;
    roomType: string;
    totalCapacity: number;
    monthlyFee: number;
    status: string;
  }
) {
  try {
    const existing = await db.select().from(rooms).where(eq(rooms.id, id)).limit(1);
    if (!existing[0]) {
      throw new BusinessError('Room not found.', 404);
    }
    if (input.totalCapacity < existing[0].occupiedBeds) {
      throw new BusinessError(
        `Capacity cannot be reduced below currently occupied beds (${existing[0].occupiedBeds}).`,
        400
      );
    }
    if (input.status === 'Maintenance' && existing[0].occupiedBeds > 0) {
      throw new BusinessError(
        'Cannot mark an occupied room as Maintenance. Reallocate or check out students first.',
        409
      );
    }
    const resolvedStatus = computeRoomStatus(
      existing[0].occupiedBeds,
      input.totalCapacity,
      input.status
    );
    const [updated] = await db
      .update(rooms)
      .set({
        roomNumber: input.roomNumber.trim().toUpperCase(),
        buildingBlock: input.buildingBlock.trim(),
        floor: input.floor,
        roomType: input.roomType,
        totalCapacity: input.totalCapacity,
        monthlyFee: input.monthlyFee,
        status: resolvedStatus,
      })
      .where(eq(rooms.id, id))
      .returning();

    return { ...updated, availableBeds: Math.max(0, updated.totalCapacity - updated.occupiedBeds) };
  } catch (error) {
    wrapDbError('update room', error);
  }
}

export async function deleteRoom(id: number) {
  try {
    const existing = await db.select().from(rooms).where(eq(rooms.id, id)).limit(1);
    if (!existing[0]) {
      throw new BusinessError('Room not found.', 404);
    }
    if (existing[0].occupiedBeds > 0) {
      throw new BusinessError(
        `Room ${existing[0].roomNumber} currently has ${existing[0].occupiedBeds} occupied bed(s) and cannot be deleted.`,
        409
      );
    }
    const activeAllocs = await db
      .select({ id: roomAllocations.id })
      .from(roomAllocations)
      .where(eq(roomAllocations.roomId, id))
      .limit(1);
    if (activeAllocs.length > 0) {
      throw new BusinessError(
        `Room ${existing[0].roomNumber} has historical allocation records and cannot be deleted. Set it to Maintenance instead.`,
        409
      );
    }
    await db.delete(rooms).where(eq(rooms.id, id));
    return { deleted: true };
  } catch (error) {
    wrapDbError('delete room', error);
  }
}

function getEffectivePaidAmount(row: {
  amount: number;
  paidAmount: number | null | undefined;
  status: string;
}): number {
  const rawPaid = Number(row.paidAmount ?? 0);
  if (rawPaid > 0) return Math.min(row.amount, rawPaid);
  if (row.status === 'Paid') return row.amount;
  return 0;
}

function resolvePaymentAmounts(
  totalAmount: number,
  paidAmountInput?: number,
  requestedStatus?: string
): { amount: number; paidAmount: number; balanceAmount: number; status: 'Paid' | 'Partial' | 'Pending' } {
  if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
    throw new BusinessError('Total fee amount must be greater than zero.', 400);
  }
  let paidAmount: number;
  if (paidAmountInput !== undefined) {
    if (!Number.isFinite(paidAmountInput) || paidAmountInput < 0) {
      throw new BusinessError('Amount paid cannot be negative.', 400);
    }
    if (paidAmountInput > totalAmount) {
      throw new BusinessError('Amount paid cannot exceed the total fee amount.', 400);
    }
    paidAmount = Math.round(paidAmountInput);
  } else if (requestedStatus === 'Paid') {
    paidAmount = totalAmount;
  } else {
    paidAmount = 0;
  }

  const balanceAmount = Math.max(0, totalAmount - paidAmount);
  const status: 'Paid' | 'Partial' | 'Pending' =
    paidAmount >= totalAmount ? 'Paid' : paidAmount > 0 ? 'Partial' : 'Pending';

  return { amount: totalAmount, paidAmount, balanceAmount, status };
}

// ---------- STUDENTS ----------
export async function listStudents() {
  try {
    const [rows, allFees] = await Promise.all([
      db
        .select({
          id: students.id,
          userId: students.userId,
          fullName: students.fullName,
          usn: students.usn,
          email: students.email,
          phone: students.phone,
          gender: students.gender,
          department: students.department,
          semester: students.semester,
          guardianName: students.guardianName,
          guardianPhone: students.guardianPhone,
          address: students.address,
          admissionDate: students.admissionDate,
          roomId: students.roomId,
          createdAt: students.createdAt,
          roomNumber: rooms.roomNumber,
          buildingBlock: rooms.buildingBlock,
          roomType: rooms.roomType,
          monthlyFee: rooms.monthlyFee,
        })
        .from(students)
        .leftJoin(rooms, eq(students.roomId, rooms.id))
        .orderBy(desc(students.createdAt)),
      db
        .select({
          studentId: feePayments.studentId,
          amount: feePayments.amount,
          paidAmount: feePayments.paidAmount,
          status: feePayments.status,
        })
        .from(feePayments),
    ]);

    const feeSummaryByStudent = new Map<number, { billed: number; paid: number }>();
    for (const f of allFees) {
      const current = feeSummaryByStudent.get(f.studentId) || { billed: 0, paid: 0 };
      current.billed += f.amount;
      current.paid += getEffectivePaidAmount(f);
      feeSummaryByStudent.set(f.studentId, current);
    }

    return rows.map((row) => {
      const summary = feeSummaryByStudent.get(row.id) || { billed: 0, paid: 0 };
      return {
        ...row,
        totalFeeBilled: summary.billed,
        totalFeePaid: summary.paid,
        feeBalance: Math.max(0, summary.billed - summary.paid),
      };
    });
  } catch (error) {
    wrapDbError('fetch students', error);
  }
}

export async function createStudent(input: {
  fullName: string;
  usn: string;
  email: string;
  phone: string;
  gender: string;
  department: string;
  semester: number;
  guardianName: string;
  guardianPhone: string;
  address: string;
  admissionDate: string;
  initialFee?: {
    totalFee: number;
    paidAmount: number;
    billingMonth?: string;
    paymentMethod?: string;
    notes?: string;
  };
}) {
  try {
    return await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(students)
        .values({
          fullName: input.fullName.trim(),
          usn: input.usn.trim().toUpperCase(),
          email: input.email.trim().toLowerCase(),
          phone: input.phone.trim(),
          gender: input.gender,
          department: input.department.trim(),
          semester: input.semester,
          guardianName: input.guardianName.trim(),
          guardianPhone: input.guardianPhone.trim(),
          address: input.address.trim(),
          admissionDate: input.admissionDate,
        })
        .returning();

      if (input.initialFee && input.initialFee.totalFee > 0) {
        const resolved = resolvePaymentAmounts(
          input.initialFee.totalFee,
          input.initialFee.paidAmount
        );
        const billingMonth =
          input.initialFee.billingMonth || input.admissionDate.slice(0, 7);
        const ref = `TXN-${billingMonth.replace('-', '')}-${Date.now().toString().slice(-5)}`;
        await tx.insert(feePayments).values({
          studentId: created.id,
          billingMonth,
          amount: resolved.amount,
          paidAmount: resolved.paidAmount,
          paymentDate: input.admissionDate,
          paymentMethod: input.initialFee.paymentMethod || 'UPI',
          transactionRef: ref,
          status: resolved.status,
          notes: input.initialFee.notes?.trim() || 'Initial hostel fee recorded at admission',
        });
      }

      return created;
    });
  } catch (error) {
    wrapDbError('create student', error);
  }
}

export async function updateStudent(
  id: number,
  input: {
    fullName: string;
    usn: string;
    email: string;
    phone: string;
    gender: string;
    department: string;
    semester: number;
    guardianName: string;
    guardianPhone: string;
    address: string;
    admissionDate: string;
  }
) {
  try {
    const [updated] = await db
      .update(students)
      .set({
        fullName: input.fullName.trim(),
        usn: input.usn.trim().toUpperCase(),
        email: input.email.trim().toLowerCase(),
        phone: input.phone.trim(),
        gender: input.gender,
        department: input.department.trim(),
        semester: input.semester,
        guardianName: input.guardianName.trim(),
        guardianPhone: input.guardianPhone.trim(),
        address: input.address.trim(),
        admissionDate: input.admissionDate,
      })
      .where(eq(students.id, id))
      .returning();
    if (!updated) {
      throw new BusinessError('Student not found.', 404);
    }
    return updated;
  } catch (error) {
    wrapDbError('update student', error);
  }
}

export async function deleteStudent(id: number) {
  try {
    return await db.transaction(async (tx) => {
      const existing = await tx.select().from(students).where(eq(students.id, id)).limit(1);
      if (!existing[0]) {
        throw new BusinessError('Student not found.', 404);
      }
      const student = existing[0];
      if (student.roomId) {
        const roomRows = await tx.select().from(rooms).where(eq(rooms.id, student.roomId)).limit(1);
        if (roomRows[0]) {
          const newOccupied = Math.max(0, roomRows[0].occupiedBeds - 1);
          await tx
            .update(rooms)
            .set({
              occupiedBeds: newOccupied,
              status: computeRoomStatus(newOccupied, roomRows[0].totalCapacity, roomRows[0].status),
            })
            .where(eq(rooms.id, roomRows[0].id));
        }
      }
      await tx.delete(students).where(eq(students.id, id));
      return { deleted: true };
    });
  } catch (error) {
    wrapDbError('delete student', error);
  }
}

// ---------- ROOM ALLOCATIONS (TRANSACTIONAL) ----------
export async function listAllocations() {
  try {
    return await db
      .select({
        id: roomAllocations.id,
        studentId: roomAllocations.studentId,
        studentName: students.fullName,
        studentUsn: students.usn,
        roomId: roomAllocations.roomId,
        roomNumber: rooms.roomNumber,
        buildingBlock: rooms.buildingBlock,
        checkInDate: roomAllocations.checkInDate,
        checkOutDate: roomAllocations.checkOutDate,
        status: roomAllocations.status,
        remarks: roomAllocations.remarks,
        createdAt: roomAllocations.createdAt,
      })
      .from(roomAllocations)
      .innerJoin(students, eq(roomAllocations.studentId, students.id))
      .innerJoin(rooms, eq(roomAllocations.roomId, rooms.id))
      .orderBy(desc(roomAllocations.createdAt));
  } catch (error) {
    wrapDbError('fetch room allocations', error);
  }
}

export async function allocateOrTransferRoom(input: {
  studentId: number;
  roomId: number;
  checkInDate: string;
  remarks?: string;
}) {
  try {
    return await db.transaction(async (tx) => {
      const [student] = await tx
        .select()
        .from(students)
        .where(eq(students.id, input.studentId))
        .limit(1);
      if (!student) {
        throw new BusinessError('Selected student was not found.', 404);
      }

      const [targetRoom] = await tx
        .select()
        .from(rooms)
        .where(eq(rooms.id, input.roomId))
        .limit(1);
      if (!targetRoom) {
        throw new BusinessError('Selected room was not found.', 404);
      }
      if (targetRoom.status === 'Maintenance') {
        throw new BusinessError(`Room ${targetRoom.roomNumber} is currently under maintenance.`, 409);
      }
      if (student.roomId === targetRoom.id) {
        throw new BusinessError(
          `${student.fullName} is already allocated to room ${targetRoom.roomNumber}.`,
          409
        );
      }
      if (targetRoom.occupiedBeds >= targetRoom.totalCapacity) {
        throw new BusinessError(
          `Room ${targetRoom.roomNumber} is at full capacity (${targetRoom.occupiedBeds}/${targetRoom.totalCapacity} beds occupied).`,
          409
        );
      }

      // If student already has an active room, transfer out of old room atomically
      if (student.roomId) {
        const [oldRoom] = await tx
          .select()
          .from(rooms)
          .where(eq(rooms.id, student.roomId))
          .limit(1);
        if (oldRoom) {
          const reducedBeds = Math.max(0, oldRoom.occupiedBeds - 1);
          await tx
            .update(rooms)
            .set({
              occupiedBeds: reducedBeds,
              status: computeRoomStatus(reducedBeds, oldRoom.totalCapacity, oldRoom.status),
            })
            .where(eq(rooms.id, oldRoom.id));
        }

        await tx
          .update(roomAllocations)
          .set({
            checkOutDate: input.checkInDate,
            status: 'Transferred',
          })
          .where(
            and(
              eq(roomAllocations.studentId, student.id),
              eq(roomAllocations.status, 'Active')
            )
          );
      }

      // Increment target room occupancy
      const incrementedBeds = targetRoom.occupiedBeds + 1;
      await tx
        .update(rooms)
        .set({
          occupiedBeds: incrementedBeds,
          status: computeRoomStatus(incrementedBeds, targetRoom.totalCapacity),
        })
        .where(eq(rooms.id, targetRoom.id));

      // Update student's room reference
      await tx
        .update(students)
        .set({ roomId: targetRoom.id })
        .where(eq(students.id, student.id));

      // Record new active allocation
      const [allocation] = await tx
        .insert(roomAllocations)
        .values({
          studentId: student.id,
          roomId: targetRoom.id,
          checkInDate: input.checkInDate,
          status: 'Active',
          remarks: input.remarks?.trim() || (student.roomId ? 'Room transfer' : 'Room allocated'),
        })
        .returning();

      return allocation;
    });
  } catch (error) {
    wrapDbError('allocate room', error);
  }
}

export async function checkoutAllocation(allocationId: number, checkOutDate: string) {
  try {
    return await db.transaction(async (tx) => {
      const [alloc] = await tx
        .select()
        .from(roomAllocations)
        .where(eq(roomAllocations.id, allocationId))
        .limit(1);
      if (!alloc) {
        throw new BusinessError('Allocation record not found.', 404);
      }
      if (alloc.status !== 'Active') {
        throw new BusinessError('Only active allocations can be checked out.', 409);
      }

      await tx
        .update(roomAllocations)
        .set({
          checkOutDate,
          status: 'Checked Out',
        })
        .where(eq(roomAllocations.id, allocationId));

      await tx
        .update(students)
        .set({ roomId: null })
        .where(eq(students.id, alloc.studentId));

      const [room] = await tx.select().from(rooms).where(eq(rooms.id, alloc.roomId)).limit(1);
      if (room) {
        const reducedBeds = Math.max(0, room.occupiedBeds - 1);
        await tx
          .update(rooms)
          .set({
            occupiedBeds: reducedBeds,
            status: computeRoomStatus(reducedBeds, room.totalCapacity, room.status),
          })
          .where(eq(rooms.id, room.id));
      }

      return { checkedOut: true };
    });
  } catch (error) {
    wrapDbError('check out allocation', error);
  }
}

// ---------- FEES ----------
export async function listFeePayments() {
  try {
    const rows = await db
      .select({
        id: feePayments.id,
        studentId: feePayments.studentId,
        studentName: students.fullName,
        studentUsn: students.usn,
        roomNumber: rooms.roomNumber,
        billingMonth: feePayments.billingMonth,
        amount: feePayments.amount,
        paidAmount: feePayments.paidAmount,
        paymentDate: feePayments.paymentDate,
        paymentMethod: feePayments.paymentMethod,
        transactionRef: feePayments.transactionRef,
        status: feePayments.status,
        notes: feePayments.notes,
        createdAt: feePayments.createdAt,
      })
      .from(feePayments)
      .innerJoin(students, eq(feePayments.studentId, students.id))
      .leftJoin(rooms, eq(students.roomId, rooms.id))
      .orderBy(desc(feePayments.paymentDate), desc(feePayments.id));

    return rows.map((row) => {
      const paidAmount = getEffectivePaidAmount(row);
      return {
        ...row,
        paidAmount,
        balanceAmount: Math.max(0, row.amount - paidAmount),
      };
    });
  } catch (error) {
    wrapDbError('fetch fee payments', error);
  }
}

export async function createFeePayment(input: {
  studentId: number;
  billingMonth: string;
  amount: number;
  paidAmount?: number;
  paymentDate: string;
  paymentMethod: string;
  transactionRef?: string;
  status?: string;
  notes?: string;
}) {
  try {
    const resolved = resolvePaymentAmounts(input.amount, input.paidAmount, input.status);
    const ref =
      input.transactionRef?.trim() ||
      `TXN-${input.billingMonth.replace('-', '')}-${Date.now().toString().slice(-5)}`;
    const [created] = await db
      .insert(feePayments)
      .values({
        studentId: input.studentId,
        billingMonth: input.billingMonth,
        amount: resolved.amount,
        paidAmount: resolved.paidAmount,
        paymentDate: input.paymentDate,
        paymentMethod: input.paymentMethod,
        transactionRef: ref,
        status: resolved.status,
        notes: input.notes?.trim() || null,
      })
      .returning();
    return {
      ...created,
      balanceAmount: Math.max(0, created.amount - created.paidAmount),
    };
  } catch (error) {
    wrapDbError('record fee payment', error);
  }
}

export async function updateFeePaymentStatus(
  id: number,
  input: {
    status?: string;
    amount?: number;
    paidAmount?: number;
    additionalPaidAmount?: number;
    paymentDate?: string;
    paymentMethod?: string;
    notes?: string;
  }
) {
  try {
    const [existing] = await db
      .select()
      .from(feePayments)
      .where(eq(feePayments.id, id))
      .limit(1);
    if (!existing) {
      throw new BusinessError('Fee payment record not found.', 404);
    }

    const currentPaid = getEffectivePaidAmount(existing);
    const nextAmount = input.amount !== undefined ? input.amount : existing.amount;

    let desiredPaid: number | undefined = input.paidAmount;
    if (input.additionalPaidAmount !== undefined) {
      if (input.additionalPaidAmount < 0) {
        throw new BusinessError('Additional paid amount cannot be negative.', 400);
      }
      desiredPaid = currentPaid + input.additionalPaidAmount;
    } else if (desiredPaid === undefined) {
      if (input.status === 'Paid') {
        desiredPaid = nextAmount;
      } else if (input.status === 'Pending') {
        desiredPaid = 0;
      } else {
        desiredPaid = currentPaid;
      }
    }

    const resolved = resolvePaymentAmounts(nextAmount, desiredPaid, input.status);

    const [updated] = await db
      .update(feePayments)
      .set({
        amount: resolved.amount,
        paidAmount: resolved.paidAmount,
        status: resolved.status,
        ...(input.paymentDate ? { paymentDate: input.paymentDate } : {}),
        ...(input.paymentMethod ? { paymentMethod: input.paymentMethod } : {}),
        ...(input.notes !== undefined ? { notes: input.notes?.trim() || null } : {}),
      })
      .where(eq(feePayments.id, id))
      .returning();

    return {
      ...updated,
      balanceAmount: Math.max(0, updated.amount - updated.paidAmount),
    };
  } catch (error) {
    wrapDbError('update fee payment', error);
  }
}

// ---------- COMPLAINTS ----------
export async function listComplaints(studentIdFilter?: number) {
  try {
    const baseQuery = db
      .select({
        id: complaints.id,
        studentId: complaints.studentId,
        studentName: students.fullName,
        studentUsn: students.usn,
        roomId: complaints.roomId,
        roomNumber: rooms.roomNumber,
        category: complaints.category,
        title: complaints.title,
        description: complaints.description,
        priority: complaints.priority,
        status: complaints.status,
        assignedTo: complaints.assignedTo,
        resolutionNotes: complaints.resolutionNotes,
        createdAt: complaints.createdAt,
        updatedAt: complaints.updatedAt,
      })
      .from(complaints)
      .innerJoin(students, eq(complaints.studentId, students.id))
      .leftJoin(rooms, eq(complaints.roomId, rooms.id));

    if (studentIdFilter !== undefined) {
      return await baseQuery
        .where(eq(complaints.studentId, studentIdFilter))
        .orderBy(desc(complaints.createdAt));
    }
    return await baseQuery.orderBy(desc(complaints.createdAt));
  } catch (error) {
    wrapDbError('fetch complaints', error);
  }
}

export async function createComplaint(input: {
  studentId: number;
  category: string;
  title: string;
  description: string;
  priority: string;
}) {
  try {
    const [student] = await db
      .select({ id: students.id, roomId: students.roomId })
      .from(students)
      .where(eq(students.id, input.studentId))
      .limit(1);
    if (!student) {
      throw new BusinessError('Student profile not found.', 404);
    }
    const [created] = await db
      .insert(complaints)
      .values({
        studentId: student.id,
        roomId: student.roomId,
        category: input.category,
        title: input.title.trim(),
        description: input.description.trim(),
        priority: input.priority,
        status: 'Pending',
      })
      .returning();
    return created;
  } catch (error) {
    wrapDbError('submit complaint', error);
  }
}

export async function updateComplaint(
  id: number,
  input: { status: string; assignedTo?: string | null; resolutionNotes?: string | null }
) {
  try {
    const [updated] = await db
      .update(complaints)
      .set({
        status: input.status,
        assignedTo: input.assignedTo?.trim() || null,
        resolutionNotes: input.resolutionNotes?.trim() || null,
        updatedAt: new Date(),
      })
      .where(eq(complaints.id, id))
      .returning();
    if (!updated) {
      throw new BusinessError('Complaint not found.', 404);
    }
    return updated;
  } catch (error) {
    wrapDbError('update complaint', error);
  }
}

// ---------- VISITORS ----------
export async function listVisitors() {
  try {
    return await db
      .select({
        id: visitors.id,
        visitorName: visitors.visitorName,
        visitorPhone: visitors.visitorPhone,
        studentId: visitors.studentId,
        studentName: students.fullName,
        studentUsn: students.usn,
        roomNumber: rooms.roomNumber,
        purpose: visitors.purpose,
        entryTime: visitors.entryTime,
        exitTime: visitors.exitTime,
        approvalStatus: visitors.approvalStatus,
        createdAt: visitors.createdAt,
      })
      .from(visitors)
      .innerJoin(students, eq(visitors.studentId, students.id))
      .leftJoin(rooms, eq(students.roomId, rooms.id))
      .orderBy(desc(visitors.createdAt));
  } catch (error) {
    wrapDbError('fetch visitors', error);
  }
}

export async function createVisitor(input: {
  visitorName: string;
  visitorPhone: string;
  studentId: number;
  purpose: string;
  entryTime: string;
  approvalStatus?: string;
}) {
  try {
    const [created] = await db
      .insert(visitors)
      .values({
        visitorName: input.visitorName.trim(),
        visitorPhone: input.visitorPhone.trim(),
        studentId: input.studentId,
        purpose: input.purpose.trim(),
        entryTime: input.entryTime,
        approvalStatus: input.approvalStatus || 'Pending',
      })
      .returning();
    return created;
  } catch (error) {
    wrapDbError('record visitor', error);
  }
}

export async function updateVisitor(
  id: number,
  input: { approvalStatus: string; exitTime?: string | null }
) {
  try {
    const [updated] = await db
      .update(visitors)
      .set({
        approvalStatus: input.approvalStatus,
        ...(input.exitTime !== undefined ? { exitTime: input.exitTime } : {}),
      })
      .where(eq(visitors.id, id))
      .returning();
    if (!updated) {
      throw new BusinessError('Visitor entry not found.', 404);
    }
    return updated;
  } catch (error) {
    wrapDbError('update visitor entry', error);
  }
}

// ---------- ATTENDANCE ----------
export async function listAttendance(studentIdFilter?: number) {
  try {
    const baseQuery = db
      .select({
        id: attendance.id,
        studentId: attendance.studentId,
        studentName: students.fullName,
        studentUsn: students.usn,
        roomNumber: rooms.roomNumber,
        date: attendance.date,
        entryTime: attendance.entryTime,
        exitTime: attendance.exitTime,
        status: attendance.status,
        remarks: attendance.remarks,
        createdAt: attendance.createdAt,
      })
      .from(attendance)
      .innerJoin(students, eq(attendance.studentId, students.id))
      .leftJoin(rooms, eq(students.roomId, rooms.id));

    if (studentIdFilter !== undefined) {
      return await baseQuery
        .where(eq(attendance.studentId, studentIdFilter))
        .orderBy(desc(attendance.date), desc(attendance.id));
    }
    return await baseQuery.orderBy(desc(attendance.date), desc(attendance.id));
  } catch (error) {
    wrapDbError('fetch attendance records', error);
  }
}

export async function createAttendance(input: {
  studentId: number;
  date: string;
  entryTime?: string | null;
  exitTime?: string | null;
  status: string;
  remarks?: string | null;
}) {
  try {
    const [created] = await db
      .insert(attendance)
      .values({
        studentId: input.studentId,
        date: input.date,
        entryTime: input.entryTime || null,
        exitTime: input.exitTime || null,
        status: input.status,
        remarks: input.remarks?.trim() || null,
      })
      .returning();
    return created;
  } catch (error) {
    wrapDbError('record attendance', error);
  }
}

// ---------- NOTICES ----------
export async function listNotices() {
  try {
    return await db
      .select()
      .from(notices)
      .orderBy(desc(notices.isPinned), desc(notices.createdAt));
  } catch (error) {
    wrapDbError('fetch notices', error);
  }
}

export async function createNotice(input: {
  title: string;
  content: string;
  category: string;
  postedBy: string;
  isPinned: boolean;
}) {
  try {
    const [created] = await db
      .insert(notices)
      .values({
        title: input.title.trim(),
        content: input.content.trim(),
        category: input.category,
        postedBy: input.postedBy.trim(),
        isPinned: input.isPinned,
      })
      .returning();
    return created;
  } catch (error) {
    wrapDbError('create notice', error);
  }
}

export async function deleteNotice(id: number) {
  try {
    await db.delete(notices).where(eq(notices.id, id));
    return { deleted: true };
  } catch (error) {
    wrapDbError('delete notice', error);
  }
}

// ---------- MESS MENU & FOOD RATINGS ----------
const DAY_ORDER: Record<string, number> = {
  Monday: 1,
  Tuesday: 2,
  Wednesday: 3,
  Thursday: 4,
  Friday: 5,
  Saturday: 6,
  Sunday: 7,
};

const MEAL_ORDER: Record<string, number> = {
  Breakfast: 1,
  Lunch: 2,
  'Evening Snacks': 3,
  Dinner: 4,
};

export async function listMessMenuMeals(studentIdForMyRating?: number | null) {
  try {
    const [meals, allRatings] = await Promise.all([
      db.select().from(messMenuMeals),
      db.select().from(mealRatings).orderBy(desc(mealRatings.createdAt)),
    ]);

    const ratingStats = new Map<number, { sum: number; count: number }>();
    const myRatingMap = new Map<
      number,
      { id: number; rating: number; feedback: string | null; ratingDate: string }
    >();

    for (const r of allRatings) {
      const current = ratingStats.get(r.mealId) || { sum: 0, count: 0 };
      current.sum += r.rating;
      current.count += 1;
      ratingStats.set(r.mealId, current);

      if (studentIdForMyRating && r.studentId === studentIdForMyRating && !myRatingMap.has(r.mealId)) {
        myRatingMap.set(r.mealId, {
          id: r.id,
          rating: r.rating,
          feedback: r.feedback,
          ratingDate: r.ratingDate,
        });
      }
    }

    return meals
      .map((m) => {
        const stat = ratingStats.get(m.id);
        const averageRating = stat && stat.count > 0 ? Math.round((stat.sum / stat.count) * 10) / 10 : 0;
        return {
          ...m,
          averageRating,
          ratingCount: stat?.count ?? 0,
          myRating: myRatingMap.get(m.id) ?? null,
        };
      })
      .sort((a, b) => {
        const dayDiff = (DAY_ORDER[a.dayOfWeek] ?? 99) - (DAY_ORDER[b.dayOfWeek] ?? 99);
        if (dayDiff !== 0) return dayDiff;
        return (MEAL_ORDER[a.mealType] ?? 99) - (MEAL_ORDER[b.mealType] ?? 99);
      });
  } catch (error) {
    wrapDbError('fetch mess menu', error);
  }
}

export async function createMessMenuMeal(input: {
  dayOfWeek: string;
  mealType: string;
  items: string;
  servingStart: string;
  servingEnd: string;
  dietaryNote?: string | null;
  specialNote?: string | null;
}) {
  try {
    const [created] = await db
      .insert(messMenuMeals)
      .values({
        dayOfWeek: input.dayOfWeek,
        mealType: input.mealType,
        items: input.items.trim(),
        servingStart: input.servingStart.trim(),
        servingEnd: input.servingEnd.trim(),
        dietaryNote: input.dietaryNote?.trim() || null,
        specialNote: input.specialNote?.trim() || null,
        updatedAt: new Date(),
      })
      .returning();
    return { ...created, averageRating: 0, ratingCount: 0, myRating: null };
  } catch (error) {
    wrapDbError('create mess menu meal', error);
  }
}

export async function updateMessMenuMeal(
  id: number,
  input: {
    dayOfWeek: string;
    mealType: string;
    items: string;
    servingStart: string;
    servingEnd: string;
    dietaryNote?: string | null;
    specialNote?: string | null;
  }
) {
  try {
    const [updated] = await db
      .update(messMenuMeals)
      .set({
        dayOfWeek: input.dayOfWeek,
        mealType: input.mealType,
        items: input.items.trim(),
        servingStart: input.servingStart.trim(),
        servingEnd: input.servingEnd.trim(),
        dietaryNote: input.dietaryNote?.trim() || null,
        specialNote: input.specialNote?.trim() || null,
        updatedAt: new Date(),
      })
      .where(eq(messMenuMeals.id, id))
      .returning();
    if (!updated) {
      throw new BusinessError('Mess menu meal not found.', 404);
    }
    return updated;
  } catch (error) {
    wrapDbError('update mess menu meal', error);
  }
}

export async function deleteMessMenuMeal(id: number) {
  try {
    await db.delete(messMenuMeals).where(eq(messMenuMeals.id, id));
    return { deleted: true };
  } catch (error) {
    wrapDbError('delete mess menu meal', error);
  }
}

export async function listMealRatings() {
  try {
    return await db
      .select({
        id: mealRatings.id,
        mealId: mealRatings.mealId,
        dayOfWeek: messMenuMeals.dayOfWeek,
        mealType: messMenuMeals.mealType,
        items: messMenuMeals.items,
        studentId: mealRatings.studentId,
        studentName: students.fullName,
        studentUsn: students.usn,
        roomNumber: rooms.roomNumber,
        ratingDate: mealRatings.ratingDate,
        rating: mealRatings.rating,
        feedback: mealRatings.feedback,
        createdAt: mealRatings.createdAt,
      })
      .from(mealRatings)
      .innerJoin(messMenuMeals, eq(mealRatings.mealId, messMenuMeals.id))
      .innerJoin(students, eq(mealRatings.studentId, students.id))
      .leftJoin(rooms, eq(students.roomId, rooms.id))
      .orderBy(desc(mealRatings.createdAt));
  } catch (error) {
    wrapDbError('fetch meal ratings', error);
  }
}

export async function submitMealRating(input: {
  mealId: number;
  studentId: number;
  rating: number;
  feedback?: string | null;
  ratingDate: string;
}) {
  try {
    const [meal] = await db
      .select({ id: messMenuMeals.id })
      .from(messMenuMeals)
      .where(eq(messMenuMeals.id, input.mealId))
      .limit(1);
    if (!meal) {
      throw new BusinessError('Selected meal was not found.', 404);
    }

    const existing = await db
      .select({ id: mealRatings.id })
      .from(mealRatings)
      .where(
        and(
          eq(mealRatings.mealId, input.mealId),
          eq(mealRatings.studentId, input.studentId),
          eq(mealRatings.ratingDate, input.ratingDate)
        )
      )
      .limit(1);

    if (existing[0]) {
      const [updated] = await db
        .update(mealRatings)
        .set({
          rating: input.rating,
          feedback: input.feedback?.trim() || null,
        })
        .where(eq(mealRatings.id, existing[0].id))
        .returning();
      return updated;
    }

    const [created] = await db
      .insert(mealRatings)
      .values({
        mealId: input.mealId,
        studentId: input.studentId,
        ratingDate: input.ratingDate,
        rating: input.rating,
        feedback: input.feedback?.trim() || null,
      })
      .returning();
    return created;
  } catch (error) {
    wrapDbError('submit meal rating', error);
  }
}

// ---------- LOST ITEMS (ROOM / HOSTEL LOST & FOUND) ----------
export async function listLostItems(studentIdFilter?: number) {
  try {
    const baseQuery = db
      .select({
        id: lostItems.id,
        studentId: lostItems.studentId,
        studentName: students.fullName,
        studentUsn: students.usn,
        roomId: lostItems.roomId,
        roomNumber: rooms.roomNumber,
        itemName: lostItems.itemName,
        category: lostItems.category,
        description: lostItems.description,
        lastSeenLocation: lostItems.lastSeenLocation,
        lostDate: lostItems.lostDate,
        status: lostItems.status,
        foundLocation: lostItems.foundLocation,
        wardenRemarks: lostItems.wardenRemarks,
        createdAt: lostItems.createdAt,
        updatedAt: lostItems.updatedAt,
      })
      .from(lostItems)
      .innerJoin(students, eq(lostItems.studentId, students.id))
      .leftJoin(rooms, eq(lostItems.roomId, rooms.id));

    if (studentIdFilter !== undefined) {
      return await baseQuery
        .where(eq(lostItems.studentId, studentIdFilter))
        .orderBy(desc(lostItems.createdAt));
    }
    return await baseQuery.orderBy(desc(lostItems.createdAt));
  } catch (error) {
    wrapDbError('fetch lost items', error);
  }
}

export async function createLostItem(input: {
  studentId: number;
  itemName: string;
  category: string;
  description: string;
  lastSeenLocation: string;
  lostDate: string;
}) {
  try {
    const [student] = await db
      .select({ id: students.id, roomId: students.roomId })
      .from(students)
      .where(eq(students.id, input.studentId))
      .limit(1);
    if (!student) {
      throw new BusinessError('Student profile not found.', 404);
    }

    const [created] = await db
      .insert(lostItems)
      .values({
        studentId: student.id,
        roomId: student.roomId,
        itemName: input.itemName.trim(),
        category: input.category,
        description: input.description.trim(),
        lastSeenLocation: input.lastSeenLocation.trim(),
        lostDate: input.lostDate,
        status: 'Reported',
      })
      .returning();
    return created;
  } catch (error) {
    wrapDbError('report lost item', error);
  }
}

export async function updateLostItem(
  id: number,
  input: {
    status: string;
    foundLocation?: string | null;
    wardenRemarks?: string | null;
  }
) {
  try {
    const [updated] = await db
      .update(lostItems)
      .set({
        status: input.status,
        foundLocation: input.foundLocation?.trim() || null,
        wardenRemarks: input.wardenRemarks?.trim() || null,
        updatedAt: new Date(),
      })
      .where(eq(lostItems.id, id))
      .returning();
    if (!updated) {
      throw new BusinessError('Lost item report not found.', 404);
    }
    return updated;
  } catch (error) {
    wrapDbError('update lost item report', error);
  }
}

// ---------- FOOD DELIVERIES (SECURITY GATE TO ROOM DELIVERY) ----------
export async function listFoodDeliveries(studentIdFilter?: number) {
  try {
    const baseQuery = db
      .select({
        id: foodDeliveries.id,
        studentId: foodDeliveries.studentId,
        studentName: students.fullName,
        studentUsn: students.usn,
        studentPhone: students.phone,
        roomId: foodDeliveries.roomId,
        roomNumber: rooms.roomNumber,
        buildingBlock: rooms.buildingBlock,
        platform: foodDeliveries.platform,
        restaurantName: foodDeliveries.restaurantName,
        orderReference: foodDeliveries.orderReference,
        itemsSummary: foodDeliveries.itemsSummary,
        expectedTime: foodDeliveries.expectedTime,
        deliveryPersonContact: foodDeliveries.deliveryPersonContact,
        paymentMode: foodDeliveries.paymentMode,
        deliveryInstructions: foodDeliveries.deliveryInstructions,
        status: foodDeliveries.status,
        securityGuardName: foodDeliveries.securityGuardName,
        gateReceivedAt: foodDeliveries.gateReceivedAt,
        deliveredAt: foodDeliveries.deliveredAt,
        securityNotes: foodDeliveries.securityNotes,
        createdAt: foodDeliveries.createdAt,
        updatedAt: foodDeliveries.updatedAt,
      })
      .from(foodDeliveries)
      .innerJoin(students, eq(foodDeliveries.studentId, students.id))
      .leftJoin(rooms, eq(foodDeliveries.roomId, rooms.id));

    if (studentIdFilter !== undefined) {
      return await baseQuery
        .where(eq(foodDeliveries.studentId, studentIdFilter))
        .orderBy(desc(foodDeliveries.createdAt));
    }
    return await baseQuery.orderBy(desc(foodDeliveries.createdAt));
  } catch (error) {
    wrapDbError('fetch food deliveries', error);
  }
}

export async function createFoodDelivery(input: {
  studentId: number;
  platform: string;
  restaurantName: string;
  orderReference: string;
  itemsSummary: string;
  expectedTime: string;
  deliveryPersonContact?: string | null;
  paymentMode: string;
  deliveryInstructions?: string | null;
}) {
  try {
    const [student] = await db
      .select({ id: students.id, roomId: students.roomId })
      .from(students)
      .where(eq(students.id, input.studentId))
      .limit(1);
    if (!student) {
      throw new BusinessError('Student profile not found.', 404);
    }

    const [created] = await db
      .insert(foodDeliveries)
      .values({
        studentId: student.id,
        roomId: student.roomId,
        platform: input.platform,
        restaurantName: input.restaurantName.trim(),
        orderReference: input.orderReference.trim(),
        itemsSummary: input.itemsSummary.trim(),
        expectedTime: input.expectedTime.trim(),
        deliveryPersonContact: input.deliveryPersonContact?.trim() || null,
        paymentMode: input.paymentMode,
        deliveryInstructions: input.deliveryInstructions?.trim() || null,
        status: 'Ordered',
      })
      .returning();
    return created;
  } catch (error) {
    wrapDbError('log food delivery order', error);
  }
}

export async function updateFoodDelivery(
  id: number,
  input: {
    status: string;
    securityGuardName?: string | null;
    gateReceivedAt?: string | null;
    deliveredAt?: string | null;
    securityNotes?: string | null;
  }
) {
  try {
    const [existing] = await db
      .select()
      .from(foodDeliveries)
      .where(eq(foodDeliveries.id, id))
      .limit(1);
    if (!existing) {
      throw new BusinessError('Food delivery entry not found.', 404);
    }

    const nowTime = new Date().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });

    const resolvedGateTime =
      input.gateReceivedAt !== undefined
        ? input.gateReceivedAt?.trim() || null
        : existing.gateReceivedAt ||
          (input.status === 'Arrived at Gate' ||
          input.status === 'Out for Room Delivery' ||
          input.status === 'Delivered to Room'
            ? nowTime
            : null);

    const resolvedDeliveredTime =
      input.deliveredAt !== undefined
        ? input.deliveredAt?.trim() || null
        : input.status === 'Delivered to Room'
          ? existing.deliveredAt || nowTime
          : existing.deliveredAt;

    const [updated] = await db
      .update(foodDeliveries)
      .set({
        status: input.status,
        securityGuardName:
          input.securityGuardName !== undefined
            ? input.securityGuardName?.trim() || null
            : existing.securityGuardName,
        gateReceivedAt: resolvedGateTime,
        deliveredAt: resolvedDeliveredTime,
        securityNotes:
          input.securityNotes !== undefined
            ? input.securityNotes?.trim() || null
            : existing.securityNotes,
        updatedAt: new Date(),
      })
      .where(eq(foodDeliveries.id, id))
      .returning();

    return updated;
  } catch (error) {
    wrapDbError('update food delivery status', error);
  }
}

export async function cancelOwnFoodDelivery(id: number, studentId: number) {
  try {
    const [existing] = await db
      .select()
      .from(foodDeliveries)
      .where(and(eq(foodDeliveries.id, id), eq(foodDeliveries.studentId, studentId)))
      .limit(1);
    if (!existing) {
      throw new BusinessError('Food delivery order not found.', 404);
    }
    if (existing.status !== 'Ordered') {
      throw new BusinessError(
        'This order has already been handled by security and can no longer be cancelled here.',
        409
      );
    }
    const [updated] = await db
      .update(foodDeliveries)
      .set({ status: 'Cancelled', updatedAt: new Date() })
      .where(eq(foodDeliveries.id, id))
      .returning();
    return updated;
  } catch (error) {
    wrapDbError('cancel food delivery order', error);
  }
}

// ---------- DASHBOARD AGGREGATION ----------
export async function getAdminDashboardSummary() {
  try {
    const [allStudents, allRooms, allPayments, allComplaints, allVisitors] = await Promise.all([
      listStudents(),
      listRooms(),
      listFeePayments(),
      listComplaints(),
      listVisitors(),
    ]);

    const occupiedRooms = allRooms.filter((r) => r.occupiedBeds > 0).length;
    const availableRooms = allRooms.filter(
      (r) => r.occupiedBeds < r.totalCapacity && r.status !== 'Maintenance'
    ).length;
    const totalCapacity = allRooms.reduce((sum, r) => sum + r.totalCapacity, 0);
    const occupiedBeds = allRooms.reduce((sum, r) => sum + r.occupiedBeds, 0);

    const totalFeeCollected = allPayments.reduce((sum, p) => sum + p.paidAmount, 0);
    const pendingFees = allPayments.reduce((sum, p) => sum + p.balanceAmount, 0);
    const activeComplaints = allComplaints.filter((c) => c.status !== 'Resolved').length;

    const todayStr = new Date().toISOString().slice(0, 10);
    const visitorsToday = allVisitors.filter(
      (v) => v.entryTime.startsWith(todayStr) || v.approvalStatus === 'Pending'
    ).length;

    // Group occupancy by building block
    const blockMap = new Map<string, { block: string; occupied: number; available: number; capacity: number }>();
    for (const room of allRooms) {
      const current = blockMap.get(room.buildingBlock) || {
        block: room.buildingBlock,
        occupied: 0,
        available: 0,
        capacity: 0,
      };
      current.occupied += room.occupiedBeds;
      current.capacity += room.totalCapacity;
      current.available += Math.max(0, room.totalCapacity - room.occupiedBeds);
      blockMap.set(room.buildingBlock, current);
    }

    // Group fee collection by billing month
    const monthMap = new Map<string, { month: string; collected: number; pending: number }>();
    for (const p of allPayments) {
      const current = monthMap.get(p.billingMonth) || {
        month: p.billingMonth,
        collected: 0,
        pending: 0,
      };
      current.collected += p.paidAmount;
      current.pending += p.balanceAmount;
      monthMap.set(p.billingMonth, current);
    }

    const monthlyFeeCollection = Array.from(monthMap.values()).sort((a, b) =>
      a.month.localeCompare(b.month)
    );

    return {
      kpis: {
        totalStudents: allStudents.length,
        totalRooms: allRooms.length,
        occupiedRooms,
        availableRooms,
        totalCapacity,
        occupiedBeds,
        totalFeeCollected,
        pendingFees,
        activeComplaints,
        visitorsToday,
      },
      recentStudents: allStudents.slice(0, 6),
      occupancyByBlock: Array.from(blockMap.values()),
      monthlyFeeCollection,
      recentComplaints: allComplaints.slice(0, 5),
    };
  } catch (error) {
    wrapDbError('build dashboard summary', error);
  }
}

export async function getStudentPortalSummary(targetStudentId: number | null, isAdmin: boolean) {
  try {
    const [allNotices, allStudentsList] = await Promise.all([
      listNotices(),
      isAdmin ? listStudents() : Promise.resolve([]),
    ]);
    const availablePreviewStudents = isAdmin
      ? allStudentsList.map((s) => ({ id: s.id, fullName: s.fullName, usn: s.usn }))
      : undefined;

    const resolvedId = targetStudentId ?? (isAdmin && allStudentsList[0] ? allStudentsList[0].id : null);

    if (!resolvedId) {
      const messMenu = await listMessMenuMeals(null);
      return {
        student: null,
        room: null,
        payments: [],
        feeSummary: { totalBilled: 0, totalPaid: 0, pendingAmount: 0, monthlyFee: 0 },
        complaints: [],
        notices: allNotices,
        attendance: [],
        messMenu,
        lostItems: [],
        foodDeliveries: [],
        availablePreviewStudents,
      };
    }

    const studentRows = await db
      .select({
        id: students.id,
        userId: students.userId,
        fullName: students.fullName,
        usn: students.usn,
        email: students.email,
        phone: students.phone,
        gender: students.gender,
        department: students.department,
        semester: students.semester,
        guardianName: students.guardianName,
        guardianPhone: students.guardianPhone,
        address: students.address,
        admissionDate: students.admissionDate,
        roomId: students.roomId,
        createdAt: students.createdAt,
        roomNumber: rooms.roomNumber,
        buildingBlock: rooms.buildingBlock,
        roomType: rooms.roomType,
        monthlyFee: rooms.monthlyFee,
      })
      .from(students)
      .leftJoin(rooms, eq(students.roomId, rooms.id))
      .where(eq(students.id, resolvedId))
      .limit(1);

    const student = studentRows[0] || null;
    if (!student) {
      const messMenu = await listMessMenuMeals(null);
      return {
        student: null,
        room: null,
        payments: [],
        feeSummary: { totalBilled: 0, totalPaid: 0, pendingAmount: 0, monthlyFee: 0 },
        complaints: [],
        notices: allNotices,
        attendance: [],
        messMenu,
        lostItems: [],
        foodDeliveries: [],
        availablePreviewStudents,
      };
    }

    let roomData = null;
    if (student.roomId) {
      const [roomRow] = await db
        .select()
        .from(rooms)
        .where(eq(rooms.id, student.roomId))
        .limit(1);
      if (roomRow) {
        roomData = {
          ...roomRow,
          availableBeds: Math.max(0, roomRow.totalCapacity - roomRow.occupiedBeds),
        };
      }
    }

    const [
      rawStudentPayments,
      studentComplaints,
      studentAttendance,
      messMenu,
      studentLostItems,
      studentFoodDeliveries,
    ] = await Promise.all([
      db
        .select({
          id: feePayments.id,
          studentId: feePayments.studentId,
          studentName: students.fullName,
          studentUsn: students.usn,
          roomNumber: rooms.roomNumber,
          billingMonth: feePayments.billingMonth,
          amount: feePayments.amount,
          paidAmount: feePayments.paidAmount,
          paymentDate: feePayments.paymentDate,
          paymentMethod: feePayments.paymentMethod,
          transactionRef: feePayments.transactionRef,
          status: feePayments.status,
          notes: feePayments.notes,
          createdAt: feePayments.createdAt,
        })
        .from(feePayments)
        .innerJoin(students, eq(feePayments.studentId, students.id))
        .leftJoin(rooms, eq(students.roomId, rooms.id))
        .where(eq(feePayments.studentId, student.id))
        .orderBy(desc(feePayments.paymentDate), desc(feePayments.id)),
      listComplaints(student.id),
      listAttendance(student.id),
      listMessMenuMeals(student.id),
      listLostItems(student.id),
      listFoodDeliveries(student.id),
    ]);

    const studentPayments = rawStudentPayments.map((row) => {
      const paidAmount = getEffectivePaidAmount(row);
      return {
        ...row,
        paidAmount,
        balanceAmount: Math.max(0, row.amount - paidAmount),
      };
    });

    const totalBilled = studentPayments.reduce((sum, p) => sum + p.amount, 0);
    const totalPaid = studentPayments.reduce((sum, p) => sum + p.paidAmount, 0);
    const pendingAmount = studentPayments.reduce((sum, p) => sum + p.balanceAmount, 0);

    return {
      student: {
        ...student,
        totalFeeBilled: totalBilled,
        totalFeePaid: totalPaid,
        feeBalance: pendingAmount,
      },
      room: roomData,
      payments: studentPayments,
      feeSummary: {
        totalBilled,
        totalPaid,
        pendingAmount,
        monthlyFee: roomData?.monthlyFee ?? 0,
      },
      complaints: studentComplaints,
      notices: allNotices,
      attendance: studentAttendance,
      messMenu,
      lostItems: studentLostItems,
      foodDeliveries: studentFoodDeliveries,
      availablePreviewStudents,
    };
  } catch (error) {
    wrapDbError('fetch student portal data', error);
  }
}
