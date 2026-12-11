import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, LogOut, Search } from 'lucide-react';
import { api, extractApiError } from '../../lib/api.ts';
import { Room, RoomAllocation, Student } from '../../types/hostel.ts';
import { useToast } from '../../context/ToastContext.tsx';
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Modal,
  PageHeader,
  PaginationBar,
  StatusText,
  TableSkeleton,
  formatINR,
} from '../../components/ui/CommonUI.tsx';

const PAGE_SIZE = 8;

export const AllocationsPage: React.FC = () => {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [allocations, setAllocations] = useState<RoomAllocation[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [studentId, setStudentId] = useState('');
  const [roomId, setRoomId] = useState('');
  const [checkInDate, setCheckInDate] = useState(new Date().toISOString().slice(0, 10));
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [checkoutTarget, setCheckoutTarget] = useState<RoomAllocation | null>(null);
  const [checkingOut, setCheckingOut] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [allocRes, stRes, rmRes] = await Promise.all([
        api.get<RoomAllocation[]>('/allocations'),
        api.get<Student[]>('/students'),
        api.get<Room[]>('/rooms'),
      ]);
      setAllocations(allocRes.data);
      setStudents(stRes.data);
      setRooms(rmRes.data);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const availableRooms = useMemo(
    () => rooms.filter((r) => r.availableBeds > 0 && r.status !== 'Maintenance'),
    [rooms]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allocations.filter((a) => {
      if (statusFilter !== 'ALL' && a.status !== statusFilter) return false;
      if (!q) return true;
      return (
        a.studentName.toLowerCase().includes(q) ||
        a.studentUsn.toLowerCase().includes(q) ||
        a.roomNumber.toLowerCase().includes(q)
      );
    });
  }, [allocations, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter]);

  const selectedStudent = students.find((s) => String(s.id) === studentId);

  const selectableRooms = useMemo(
    () =>
      availableRooms.filter(
        (r) => !selectedStudent?.roomId || r.id !== selectedStudent.roomId
      ),
    [availableRooms, selectedStudent]
  );

  const openAllocationModal = () => {
    setModalOpen(true);
    void loadAll();
  };

  const handleAllocate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/allocations', {
        studentId: Number(studentId),
        roomId: Number(roomId),
        checkInDate,
        remarks,
      });
      showToast(
        selectedStudent?.roomId
          ? `Transferred ${selectedStudent.fullName} to new room successfully`
          : 'Room allocated and bed availability updated'
      );
      setModalOpen(false);
      setStudentId('');
      setRoomId('');
      setRemarks('');
      await loadAll();
    } catch (err) {
      showToast(extractApiError(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckout = async () => {
    if (!checkoutTarget) return;
    setCheckingOut(true);
    try {
      await api.post(`/allocations/${checkoutTarget.id}/checkout`, {
        checkOutDate: new Date().toISOString().slice(0, 10),
      });
      showToast(
        `Checked out ${checkoutTarget.studentName} from Room ${checkoutTarget.roomNumber}`
      );
      setCheckoutTarget(null);
      await loadAll();
    } catch (err) {
      showToast(extractApiError(err), 'error');
    } finally {
      setCheckingOut(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Room Allocation & Transfers"
        subtitle="Assign rooms, process room transfers, and record student check-outs with automatic bed availability checks."
        actions={
          <button
            type="button"
            onClick={openAllocationModal}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <KeyRound className="w-4 h-4" />
            Allocate / Transfer Room
          </button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={loadAll} />}

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Active Allocations</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {allocations.filter((a) => a.status === 'Active').length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Students Awaiting Room</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-amber-700">
            {students.filter((s) => !s.roomId).length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Open Beds Available</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-emerald-700">
            {availableRooms.reduce((sum, r) => sum + r.availableBeds, 0)}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by student name, USN, or room number..."
            className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
        >
          <option value="ALL">All Statuses</option>
          <option value="Active">Active</option>
          <option value="Transferred">Transferred</option>
          <option value="Checked Out">Checked Out</option>
        </select>
      </div>

      {loading ? (
        <TableSkeleton rows={6} cols={7} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No room allocations found"
          description="Allocate a room to an admitted student to start tracking occupancy history."
          action={
            <button
              type="button"
              onClick={openAllocationModal}
              className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
            >
              Allocate Room
            </button>
          }
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Room</th>
                  <th className="py-3 px-4">Check-In Date</th>
                  <th className="py-3 px-4">Check-Out Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Remarks</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {paginated.map((alloc) => (
                  <tr key={alloc.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-medium text-slate-900">{alloc.studentName}</div>
                      <div className="font-mono text-xs text-slate-500 tabular-nums">
                        {alloc.studentUsn}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs whitespace-nowrap">
                      <span className="font-semibold text-slate-900">{alloc.roomNumber}</span>
                      <span className="text-slate-400"> · {alloc.buildingBlock}</span>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {alloc.checkInDate}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {alloc.checkOutDate || '—'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <StatusText status={alloc.status} />
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 max-w-xs truncate">
                      {alloc.remarks || '—'}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {alloc.status === 'Active' ? (
                        <button
                          type="button"
                          onClick={() => setCheckoutTarget(alloc)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-md transition-colors"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          Check Out
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">Completed</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar
            page={page}
            totalPages={totalPages}
            totalItems={filtered.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* Allocate / Change Room Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Allocate or Change Student Room"
        subtitle="Transactions validate live bed capacity to prevent over-allocation."
      >
        <form onSubmit={handleAllocate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Select Student</label>
            <select
              required
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
            >
              <option value="">Choose a student...</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} ({s.usn}) —{' '}
                  {s.roomNumber ? `Currently in ${s.roomNumber}` : 'Unassigned'}
                </option>
              ))}
            </select>
            {selectedStudent?.roomNumber && (
              <p className="mt-1.5 text-xs text-amber-700">
                Note: This student is currently in Room {selectedStudent.roomNumber}. Submitting
                will automatically transfer them and release their previous bed.
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Target Available Room
            </label>
            <select
              required
              value={roomId}
              onChange={(e) => setRoomId(e.target.value)}
              disabled={selectableRooms.length === 0}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600 disabled:bg-slate-50 disabled:text-slate-400"
            >
              <option value="">
                {selectableRooms.length === 0
                  ? 'No available rooms with open beds'
                  : 'Choose an available room...'}
              </option>
              {selectableRooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.roomNumber} · {r.buildingBlock} ({r.roomType}) — {r.availableBeds} bed(s) free
                  · {formatINR(r.monthlyFee)}/mo
                </option>
              ))}
            </select>
            {selectableRooms.length === 0 && (
              <p className="mt-1.5 text-xs text-amber-700">
                No open rooms found.{' '}
                <button
                  type="button"
                  onClick={() => {
                    setModalOpen(false);
                    navigate('/rooms');
                  }}
                  className="font-semibold underline hover:text-amber-900"
                >
                  Add or open a room in Room Management
                </button>{' '}
                first.
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Check-In Date</label>
            <input
              type="date"
              required
              value={checkInDate}
              onChange={(e) => setCheckInDate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Remarks</label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="e.g. New semester check-in or transfer request"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
            />
          </div>

          <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !studentId || !roomId}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
            >
              {submitting
                ? 'Allocating...'
                : selectedStudent?.roomNumber
                ? 'Confirm Room Transfer'
                : 'Confirm Allocation'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(checkoutTarget)}
        title="Confirm Student Check-Out"
        message={`Record check-out for ${checkoutTarget?.studentName} from Room ${checkoutTarget?.roomNumber}? This will release the bed immediately.`}
        confirmLabel="Confirm Check-Out"
        busy={checkingOut}
        onCancel={() => setCheckoutTarget(null)}
        onConfirm={handleCheckout}
      />
    </div>
  );
};
