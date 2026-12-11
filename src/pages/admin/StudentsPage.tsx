import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { Plus, Search, Eye, Pencil, Trash2, ArrowUpDown, Wallet } from 'lucide-react';
import { api, extractApiError } from '../../lib/api.ts';
import { FeePayment, Student } from '../../types/hostel.ts';
import { useToast } from '../../context/ToastContext.tsx';
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Modal,
  PageHeader,
  PaginationBar,
  TableSkeleton,
  formatINR,
} from '../../components/ui/CommonUI.tsx';

const PAGE_SIZE = 8;

const EMPTY_FORM = {
  fullName: '',
  usn: '',
  email: '',
  phone: '',
  gender: 'Male' as 'Male' | 'Female' | 'Other',
  department: 'CS & Data Science',
  semester: 3,
  guardianName: '',
  guardianPhone: '',
  address: '',
  admissionDate: new Date().toISOString().slice(0, 10),
  initialTotalFee: 0,
  initialPaidAmount: 0,
  initialPaymentMethod: 'UPI' as FeePayment['paymentMethod'],
};

export const StudentsPage: React.FC = () => {
  const { showToast } = useToast();
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [roomFilter, setRoomFilter] = useState('ALL');
  const [sortField, setSortField] = useState<'fullName' | 'usn' | 'admissionDate'>('admissionDate');
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [formState, setFormState] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [viewStudent, setViewStudent] = useState<Student | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Quick Add Fee / Payment Modal right from Student Directory
  const [feeStudent, setFeeStudent] = useState<Student | null>(null);
  const [feeForm, setFeeForm] = useState({
    billingMonth: new Date().toISOString().slice(0, 7),
    amount: 6800,
    paidAmount: 6800,
    paymentDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'UPI' as FeePayment['paymentMethod'],
    notes: '',
  });
  const [savingFee, setSavingFee] = useState(false);

  const fetchStudents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.get<Student[]>('/students');
      setStudents(data);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchStudents();
  }, [fetchStudents]);

  const departments = useMemo(() => {
    const set = new Set(students.map((s) => s.department));
    return Array.from(set).sort();
  }, [students]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students
      .filter((s) => {
        if (deptFilter !== 'ALL' && s.department !== deptFilter) return false;
        if (roomFilter === 'ASSIGNED' && !s.roomId) return false;
        if (roomFilter === 'UNASSIGNED' && s.roomId) return false;
        if (!q) return true;
        return (
          s.fullName.toLowerCase().includes(q) ||
          s.usn.toLowerCase().includes(q) ||
          s.email.toLowerCase().includes(q) ||
          s.phone.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const valA = a[sortField] || '';
        const valB = b[sortField] || '';
        return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
      });
  }, [students, search, deptFilter, roomFilter, sortField, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [search, deptFilter, roomFilter]);

  const openAdd = () => {
    setEditingStudent(null);
    setFormState(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEdit = (st: Student) => {
    setEditingStudent(st);
    setFormState({
      fullName: st.fullName,
      usn: st.usn,
      email: st.email,
      phone: st.phone,
      gender: st.gender,
      department: st.department,
      semester: st.semester,
      guardianName: st.guardianName,
      guardianPhone: st.guardianPhone,
      address: st.address,
      admissionDate: st.admissionDate,
      initialTotalFee: 0,
      initialPaidAmount: 0,
      initialPaymentMethod: 'UPI',
    });
    setFormOpen(true);
  };

  const openQuickFeeModal = (st: Student) => {
    const suggested = st.monthlyFee || 6800;
    setFeeStudent(st);
    setFeeForm({
      billingMonth: new Date().toISOString().slice(0, 7),
      amount: suggested,
      paidAmount: suggested,
      paymentDate: new Date().toISOString().slice(0, 10),
      paymentMethod: 'UPI',
      notes: '',
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent && formState.initialTotalFee > 0 && formState.initialPaidAmount > formState.initialTotalFee) {
      showToast('Amount paid cannot exceed total hostel fee.', 'error');
      return;
    }
    setSaving(true);
    try {
      const basePayload = {
        fullName: formState.fullName,
        usn: formState.usn,
        email: formState.email,
        phone: formState.phone,
        gender: formState.gender,
        department: formState.department,
        semester: formState.semester,
        guardianName: formState.guardianName,
        guardianPhone: formState.guardianPhone,
        address: formState.address,
        admissionDate: formState.admissionDate,
      };
      if (editingStudent) {
        await api.put(`/students/${editingStudent.id}`, basePayload);
        showToast(`Updated record for ${formState.fullName}`);
      } else {
        await api.post('/students', {
          ...basePayload,
          ...(formState.initialTotalFee > 0
            ? {
                initialFee: {
                  totalFee: formState.initialTotalFee,
                  paidAmount: formState.initialPaidAmount,
                  billingMonth: formState.admissionDate.slice(0, 7),
                  paymentMethod: formState.initialPaymentMethod,
                },
              }
            : {}),
        });
        showToast(`Registered ${formState.fullName} (${formState.usn.toUpperCase()})`);
      }
      setFormOpen(false);
      await fetchStudents();
    } catch (err) {
      showToast(extractApiError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveQuickFee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feeStudent) return;
    if (feeForm.paidAmount > feeForm.amount) {
      showToast('Amount paid cannot exceed total fee.', 'error');
      return;
    }
    setSavingFee(true);
    try {
      await api.post('/fees', {
        studentId: feeStudent.id,
        billingMonth: feeForm.billingMonth,
        amount: feeForm.amount,
        paidAmount: feeForm.paidAmount,
        paymentDate: feeForm.paymentDate,
        paymentMethod: feeForm.paymentMethod,
        notes: feeForm.notes || undefined,
      });
      showToast(`Saved hostel fee for ${feeStudent.fullName}`);
      setFeeStudent(null);
      await fetchStudents();
    } catch (err) {
      showToast(extractApiError(err), 'error');
    } finally {
      setSavingFee(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/students/${deleteTarget.id}`);
      showToast(`Removed student record for ${deleteTarget.fullName}`);
      setDeleteTarget(null);
      await fetchStudents();
    } catch (err) {
      showToast(extractApiError(err), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const toggleSort = (field: 'fullName' | 'usn' | 'admissionDate') => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Student Management"
        subtitle="Register residents, track assigned rooms, and view each student's hostel fees paid and remaining balance."
        actions={
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Student
          </button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={fetchStudents} />}

      {/* Search & Filters Bar */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by full name, USN, email, or phone..."
            className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
          />
        </div>
        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
        >
          <option value="ALL">All Departments</option>
          {departments.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        <select
          value={roomFilter}
          onChange={(e) => setRoomFilter(e.target.value)}
          className="px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
        >
          <option value="ALL">All Room Statuses</option>
          <option value="ASSIGNED">Room Assigned</option>
          <option value="UNASSIGNED">Unassigned</option>
        </select>
      </div>

      {/* Data Table */}
      {loading ? (
        <TableSkeleton rows={6} cols={8} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No students match your criteria"
          description="Try clearing your search filters or register a new hostel student."
          action={
            <button
              type="button"
              onClick={openAdd}
              className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
            >
              Add Student
            </button>
          }
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => toggleSort('fullName')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Full Name <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => toggleSort('usn')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      USN <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4">Department / Sem</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Assigned Room</th>
                  <th className="py-3 px-4 text-right">Fees (Paid / Total)</th>
                  <th className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => toggleSort('admissionDate')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Admission <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {paginated.map((st) => {
                  const billed = st.totalFeeBilled ?? 0;
                  const paid = st.totalFeePaid ?? 0;
                  const due = st.feeBalance ?? 0;
                  return (
                    <tr key={st.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                        {st.fullName}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {st.usn}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {st.department} · Sem {st.semester}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        <div>{st.email}</div>
                        <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                          {st.phone}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs whitespace-nowrap">
                        {st.roomNumber ? (
                          <span className="text-emerald-700 font-medium">
                            {st.roomNumber} · {st.buildingBlock}
                          </span>
                        ) : (
                          <span className="text-amber-700">Not allocated</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {billed > 0 ? (
                          <div>
                            <div className="font-mono text-xs tabular-nums">
                              <span className="font-semibold text-emerald-700">
                                {formatINR(paid)}
                              </span>
                              <span className="text-slate-400"> / </span>
                              <span className="text-slate-800">{formatINR(billed)}</span>
                            </div>
                            <div
                              className={`font-mono text-[11px] tabular-nums ${
                                due > 0 ? 'text-amber-700' : 'text-slate-400'
                              }`}
                            >
                              {due > 0 ? `Due ${formatINR(due)}` : 'Fully Paid'}
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openQuickFeeModal(st)}
                            className="text-xs font-medium text-emerald-700 hover:underline"
                          >
                            + Add Fee
                          </button>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {st.admissionDate}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openQuickFeeModal(st)}
                            title="Add Fee / Record Payment"
                            className="p-1.5 rounded-md text-emerald-700 hover:bg-emerald-50"
                          >
                            <Wallet className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setViewStudent(st)}
                            title="View Profile"
                            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(st)}
                            title="Edit Student"
                            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(st)}
                            title="Delete Student"
                            className="p-1.5 rounded-md text-slate-500 hover:text-rose-700 hover:bg-rose-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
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

      {/* Add / Edit Student Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingStudent ? 'Edit Student Record' : 'Register New Student'}
        subtitle="All fields are validated before saving to the hostel database."
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={formState.fullName}
                onChange={(e) => setFormState({ ...formState, fullName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                USN / Registration No.
              </label>
              <input
                type="text"
                required
                value={formState.usn}
                onChange={(e) => setFormState({ ...formState, usn: e.target.value })}
                placeholder="e.g. 1CS24CD045"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                required
                value={formState.email}
                onChange={(e) => setFormState({ ...formState, email: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number</label>
              <input
                type="text"
                required
                value={formState.phone}
                onChange={(e) => setFormState({ ...formState, phone: e.target.value })}
                placeholder="+91 98450..."
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Gender</label>
              <select
                value={formState.gender}
                onChange={(e) =>
                  setFormState({
                    ...formState,
                    gender: e.target.value as 'Male' | 'Female' | 'Other',
                  })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Department</label>
              <input
                type="text"
                required
                value={formState.department}
                onChange={(e) => setFormState({ ...formState, department: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Semester</label>
              <input
                type="number"
                min={1}
                max={8}
                required
                value={formState.semester}
                onChange={(e) => setFormState({ ...formState, semester: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Admission Date
              </label>
              <input
                type="date"
                required
                value={formState.admissionDate}
                onChange={(e) => setFormState({ ...formState, admissionDate: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Parent / Guardian Name
              </label>
              <input
                type="text"
                required
                value={formState.guardianName}
                onChange={(e) => setFormState({ ...formState, guardianName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Parent / Guardian Phone
              </label>
              <input
                type="text"
                required
                value={formState.guardianPhone}
                onChange={(e) => setFormState({ ...formState, guardianPhone: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Permanent Address
            </label>
            <textarea
              rows={2}
              required
              value={formState.address}
              onChange={(e) => setFormState({ ...formState, address: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
            />
          </div>

          {!editingStudent && (
            <div className="pt-3 border-t border-slate-200 space-y-3">
              <div>
                <p className="text-xs font-semibold text-slate-800">
                  Initial Hostel Fee &amp; Payment (Optional)
                </p>
                <p className="text-[11px] text-slate-500">
                  Enter the student&apos;s hostel fee and how much they paid now, or leave ₹0 to add
                  later in Fee Management.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Total Hostel Fee (INR)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={500000}
                    value={formState.initialTotalFee}
                    onChange={(e) => {
                      const nextTotal = Math.max(0, Number(e.target.value));
                      setFormState((prev) => ({
                        ...prev,
                        initialTotalFee: nextTotal,
                        initialPaidAmount: Math.min(prev.initialPaidAmount, nextTotal),
                      }));
                    }}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Amount Paid (INR)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={formState.initialTotalFee}
                    value={formState.initialPaidAmount}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        initialPaidAmount: Math.max(0, Number(e.target.value)),
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Payment Method
                  </label>
                  <select
                    value={formState.initialPaymentMethod}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        initialPaymentMethod: e.target.value as FeePayment['paymentMethod'],
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                  >
                    <option value="UPI">UPI</option>
                    <option value="Net Banking">Net Banking</option>
                    <option value="Debit/Credit Card">Debit/Credit Card</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cash">Cash</option>
                  </select>
                </div>
              </div>
              {formState.initialTotalFee > 0 && (
                <p className="text-xs font-mono text-slate-600 tabular-nums">
                  Balance remaining:{' '}
                  <span className="font-semibold text-amber-700">
                    {formatINR(Math.max(0, formState.initialTotalFee - formState.initialPaidAmount))}
                  </span>
                </p>
              )}
            </div>
          )}

          <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
            >
              {saving ? 'Saving...' : editingStudent ? 'Save Changes' : 'Register Student'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Quick Add Fee / Payment Modal */}
      <Modal
        open={Boolean(feeStudent)}
        onClose={() => setFeeStudent(null)}
        title="Add Hostel Fee & Amount Paid"
        subtitle={feeStudent ? `${feeStudent.fullName} (${feeStudent.usn})` : undefined}
        maxWidthClass="max-w-md"
      >
        {feeStudent && (
          <form onSubmit={handleSaveQuickFee} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Total Fee (INR)
                </label>
                <input
                  type="number"
                  min={100}
                  max={500000}
                  required
                  value={feeForm.amount}
                  onChange={(e) => {
                    const nextTotal = Math.max(0, Number(e.target.value));
                    setFeeForm((prev) => ({
                      ...prev,
                      amount: nextTotal,
                      paidAmount: Math.min(prev.paidAmount, nextTotal),
                    }));
                  }}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-700">Amount Paid (INR)</label>
                  <button
                    type="button"
                    onClick={() => setFeeForm((prev) => ({ ...prev, paidAmount: prev.amount }))}
                    className="text-[11px] font-medium text-emerald-700 hover:underline"
                  >
                    Full
                  </button>
                </div>
                <input
                  type="number"
                  min={0}
                  max={feeForm.amount}
                  required
                  value={feeForm.paidAmount}
                  onChange={(e) =>
                    setFeeForm({ ...feeForm, paidAmount: Math.max(0, Number(e.target.value)) })
                  }
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs">
              <div>
                <p className="text-slate-500">Total Fee</p>
                <p className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                  {formatINR(feeForm.amount)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Paid Now</p>
                <p className="mt-0.5 font-mono font-semibold text-emerald-700 tabular-nums">
                  {formatINR(feeForm.paidAmount)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Balance</p>
                <p className="mt-0.5 font-mono font-semibold text-amber-700 tabular-nums">
                  {formatINR(Math.max(0, feeForm.amount - feeForm.paidAmount))}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Billing Month
                </label>
                <input
                  type="month"
                  required
                  value={feeForm.billingMonth}
                  onChange={(e) => setFeeForm({ ...feeForm, billingMonth: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Payment Method
                </label>
                <select
                  value={feeForm.paymentMethod}
                  onChange={(e) =>
                    setFeeForm({
                      ...feeForm,
                      paymentMethod: e.target.value as FeePayment['paymentMethod'],
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                >
                  <option value="UPI">UPI</option>
                  <option value="Net Banking">Net Banking</option>
                  <option value="Debit/Credit Card">Debit/Credit Card</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Cash">Cash</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
              <input
                type="text"
                value={feeForm.notes}
                onChange={(e) => setFeeForm({ ...feeForm, notes: e.target.value })}
                placeholder="e.g. Monthly hostel fee or semester installment"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setFeeStudent(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingFee}
                className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
              >
                {savingFee ? 'Saving...' : 'Save Fee'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* View Profile Modal */}
      <Modal
        open={Boolean(viewStudent)}
        onClose={() => setViewStudent(null)}
        title={viewStudent?.fullName || 'Student Profile'}
        subtitle={viewStudent ? `USN ${viewStudent.usn} · ${viewStudent.department}` : undefined}
      >
        {viewStudent && (
          <div className="space-y-5">
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Email Address</dt>
                <dd className="mt-0.5 font-medium text-slate-900">{viewStudent.email}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Phone Number</dt>
                <dd className="mt-0.5 font-mono text-slate-900 tabular-nums">
                  {viewStudent.phone}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Gender &amp; Semester</dt>
                <dd className="mt-0.5 text-slate-900">
                  {viewStudent.gender} · Semester {viewStudent.semester}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Admission Date</dt>
                <dd className="mt-0.5 font-mono text-slate-900 tabular-nums">
                  {viewStudent.admissionDate}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Assigned Room</dt>
                <dd className="mt-0.5 font-medium text-emerald-700">
                  {viewStudent.roomNumber
                    ? `${viewStudent.roomNumber} (${viewStudent.buildingBlock}, ${viewStudent.roomType})`
                    : 'Unassigned'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Guardian</dt>
                <dd className="mt-0.5 text-slate-900">
                  {viewStudent.guardianName} ({viewStudent.guardianPhone})
                </dd>
              </div>
              <div className="sm:col-span-2 pt-2 border-t border-slate-100">
                <dt className="text-xs text-slate-500">Home Address</dt>
                <dd className="mt-0.5 text-slate-800">{viewStudent.address}</dd>
              </div>
            </dl>

            {/* Fee Summary inside Profile */}
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                  Hostel Fee Summary
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    const target = viewStudent;
                    setViewStudent(null);
                    openQuickFeeModal(target);
                  }}
                  className="text-xs font-medium text-emerald-700 hover:underline"
                >
                  + Add Fee / Payment
                </button>
              </div>
              <div className="grid grid-cols-3 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                <div>
                  <p className="text-slate-500">Total Fee</p>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                    {formatINR(viewStudent.totalFeeBilled ?? 0)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Amount Paid</p>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-emerald-700 tabular-nums">
                    {formatINR(viewStudent.totalFeePaid ?? 0)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Balance Due</p>
                  <p
                    className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
                      (viewStudent.feeBalance ?? 0) > 0 ? 'text-amber-700' : 'text-slate-500'
                    }`}
                  >
                    {formatINR(viewStudent.feeBalance ?? 0)}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Student Record"
        message={`Are you sure you want to permanently remove ${deleteTarget?.fullName} (${deleteTarget?.usn})? If currently allocated to a room, the bed will be released automatically.`}
        confirmLabel="Delete Student"
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
};
