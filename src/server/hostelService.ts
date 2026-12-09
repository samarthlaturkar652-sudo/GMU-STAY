import { desc, eq, and } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  attendance,
  complaints,
  feePayments,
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

function wrapDbError(action: string, error: unknown): never {
  if (error instanceof BusinessError) {
    throw error;
  }
  const pgErr = error as { code?: string; constraint?: string };
  if (pgErr?.code === '23505') {
    if (pgErr.constraint?.includes('usn')) {
      throw new BusinessError('A student with this USN / Registration Number already exists.', 409);
    }
    if (pgErr.constraint?.includes('email')) {
      throw new BusinessError('A student with this email address already exists.', 409);
    }
    if (pgErr.constraint?.includes('room_number')) {
      throw new BusinessError('A room with this room number already exists.', 409);
    }
    if (pgErr.constraint?.includes('transaction_ref')) {
      throw new BusinessError('A payment with this transaction reference already exists.', 409);
    }
    throw new BusinessError('Duplicate record violates a unique constraint.', 409);
  }
  if (pgErr?.code === '23503') {
    throw new BusinessError('Cannot complete operation because referenced records exist.', 409);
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

// ---------- STUDENTS ----------
export async function listStudents() {
  try {
    const rows = await db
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
      .orderBy(desc(students.createdAt));

    return rows;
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
}) {
  try {
    const [created] = await db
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
    return created;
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
    return await db
      .select({
        id: feePayments.id,
        studentId: feePayments.studentId,
        studentName: students.fullName,
        studentUsn: students.usn,
        roomNumber: rooms.roomNumber,
        billingMonth: feePayments.billingMonth,
        amount: feePayments.amount,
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
  } catch (error) {
    wrapDbError('fetch fee payments', error);
  }
}

export async function createFeePayment(input: {
  studentId: number;
  billingMonth: string;
  amount: number;
  paymentDate: string;
  paymentMethod: string;
  transactionRef?: string;
  status: string;
  notes?: string;
}) {
  try {
    const ref =
      input.transactionRef?.trim() ||
      `TXN-${input.billingMonth.replace('-', '')}-${Date.now().toString().slice(-5)}`;
    const [created] = await db
      .insert(feePayments)
      .values({
        studentId: input.studentId,
        billingMonth: input.billingMonth,
        amount: input.amount,
        paymentDate: input.paymentDate,
        paymentMethod: input.paymentMethod,
        transactionRef: ref,
        status: input.status,
        notes: input.notes?.trim() || null,
      })
      .returning();
    return created;
  } catch (error) {
    wrapDbError('record fee payment', error);
  }
}

export async function updateFeePaymentStatus(
  id: number,
  input: { status: string; paymentDate?: string; paymentMethod?: string; notes?: string }
) {
  try {
    const [updated] = await db
      .update(feePayments)
      .set({
        status: input.status,
        ...(input.paymentDate ? { paymentDate: input.paymentDate } : {}),
        ...(input.paymentMethod ? { paymentMethod: input.paymentMethod } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      })
      .where(eq(feePayments.id, id))
      .returning();
    if (!updated) {
      throw new BusinessError('Fee payment record not found.', 404);
    }
    return updated;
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

    const totalFeeCollected = allPayments
      .filter((p) => p.status === 'Paid')
      .reduce((sum, p) => sum + p.amount, 0);
    const pendingFees = allPayments
      .filter((p) => p.status === 'Pending' || p.status === 'Partial')
      .reduce((sum, p) => sum + p.amount, 0);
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
      if (p.status === 'Paid') {
        current.collected += p.amount;
      } else {
        current.pending += p.amount;
      }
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
    const allNotices = await listNotices();
    const allStudentsList = isAdmin ? await listStudents() : [];
    const availablePreviewStudents = isAdmin
      ? allStudentsList.map((s) => ({ id: s.id, fullName: s.fullName, usn: s.usn }))
      : undefined;

    const resolvedId = targetStudentId ?? (isAdmin && allStudentsList[0] ? allStudentsList[0].id : null);

    if (!resolvedId) {
      return {
        student: null,
        room: null,
        payments: [],
        feeSummary: { totalPaid: 0, pendingAmount: 0, monthlyFee: 0 },
        complaints: [],
        notices: allNotices,
        attendance: [],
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
      return {
        student: null,
        room: null,
        payments: [],
        feeSummary: { totalPaid: 0, pendingAmount: 0, monthlyFee: 0 },
        complaints: [],
        notices: allNotices,
        attendance: [],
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

    const [studentPayments, studentComplaints, studentAttendance] = await Promise.all([
      db
        .select({
          id: feePayments.id,
          studentId: feePayments.studentId,
          studentName: students.fullName,
          studentUsn: students.usn,
          roomNumber: rooms.roomNumber,
          billingMonth: feePayments.billingMonth,
          amount: feePayments.amount,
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
        .orderBy(desc(feePayments.paymentDate)),
      listComplaints(student.id),
      listAttendance(student.id),
    ]);

    const totalPaid = studentPayments
      .filter((p) => p.status === 'Paid')
      .reduce((sum, p) => sum + p.amount, 0);
    const pendingAmount = studentPayments
      .filter((p) => p.status !== 'Paid')
      .reduce((sum, p) => sum + p.amount, 0);

    return {
      student,
      room: roomData,
      payments: studentPayments,
      feeSummary: {
        totalPaid,
        pendingAmount,
        monthlyFee: roomData?.monthlyFee ?? 0,
      },
      complaints: studentComplaints,
      notices: allNotices,
      attendance: studentAttendance,
      availablePreviewStudents,
    };
  } catch (error) {
    wrapDbError('fetch student portal data', error);
  }
}
