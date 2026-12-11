import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  Plus,
  Receipt,
  Search,
  CheckCircle2,
  Printer,
  Wallet,
  Users,
  FileText,
} from 'lucide-react';
import { api, extractApiError } from '../../lib/api.ts';
import { FeePayment, Student } from '../../types/hostel.ts';
import { useToast } from '../../context/ToastContext.tsx';
import {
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

type FeeTab = 'students' | 'transactions';

export const FeesPage: React.FC = () => {
  const { showToast } = useToast();
  const [payments, setPayments] = useState<FeePayment[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<FeeTab>('students');
  const [search, setSearch] = useState('');
  const [monthFilter, setMonthFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [formState, setFormState] = useState({
    studentId: '',
    billingMonth: new Date().toISOString().slice(0, 7),
    amount: 6800,
    paidAmount: 6800,
    paymentDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'UPI' as FeePayment['paymentMethod'],
    transactionRef: '',
    notes: '',
  });
  const [saving, setSaving] = useState(false);

  // Follow-up payment modal for Partial / Pending records
  const [updateTarget, setUpdateTarget] = useState<FeePayment | null>(null);
  const [additionalPaid, setAdditionalPaid] = useState<number>(0);
  const [updateMethod, setUpdateMethod] = useState<FeePayment['paymentMethod']>('UPI');
  const [updateDate, setUpdateDate] = useState(new Date().toISOString().slice(0, 10));
  const [updateNotes, setUpdateNotes] = useState('');
  const [updatingPayment, setUpdatingPayment] = useState(false);

  const [receiptTarget, setReceiptTarget] = useState<FeePayment | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [feeRes, stRes] = await Promise.all([
        api.get<FeePayment[]>('/fees'),
        api.get<Student[]>('/students'),
      ]);
      setPayments(feeRes.data);
      setStudents(stRes.data);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const months = useMemo(
    () => Array.from(new Set(payments.map((p) => p.billingMonth))).sort().reverse(),
    [payments]
  );

  // Per-student fee summary rows
  const studentLedger = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students
      .map((st) => {
        const stPayments = payments.filter((p) => p.studentId === st.id);
        const totalFee = stPayments.reduce((sum, p) => sum + p.amount, 0);
        const totalPaid = stPayments.reduce((sum, p) => sum + p.paidAmount, 0);
        const balanceDue = Math.max(0, totalFee - totalPaid);
        const derivedStatus =
          totalFee === 0
            ? 'Not Billed'
            : balanceDue === 0
              ? 'Paid'
              : totalPaid > 0
                ? 'Partial'
                : 'Pending';
        return {
          student: st,
          paymentCount: stPayments.length,
          totalFee,
          totalPaid,
          balanceDue,
          derivedStatus,
        };
      })
      .filter((row) => {
        if (statusFilter !== 'ALL') {
          if (statusFilter === 'Not Billed' && row.derivedStatus !== 'Not Billed') return false;
          if (statusFilter !== 'Not Billed' && row.derivedStatus !== statusFilter) return false;
        }
        if (!q) return true;
        return (
          row.student.fullName.toLowerCase().includes(q) ||
          row.student.usn.toLowerCase().includes(q) ||
          (row.student.roomNumber || '').toLowerCase().includes(q)
        );
      });
  }, [students, payments, search, statusFilter]);

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      if (monthFilter !== 'ALL' && p.billingMonth !== monthFilter) return false;
      if (statusFilter !== 'ALL' && statusFilter !== 'Not Billed' && p.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        p.studentName.toLowerCase().includes(q) ||
        p.studentUsn.toLowerCase().includes(q) ||
        p.transactionRef.toLowerCase().includes(q)
      );
    });
  }, [payments, search, monthFilter, statusFilter]);

  const totalBilled = useMemo(
    () => payments.reduce((sum, p) => sum + p.amount, 0),
    [payments]
  );
  const totalCollected = useMemo(
    () => payments.reduce((sum, p) => sum + p.paidAmount, 0),
    [payments]
  );
  const totalPending = useMemo(
    () => payments.reduce((sum, p) => sum + p.balanceAmount, 0),
    [payments]
  );

  const activeListLength =
    activeTab === 'students' ? studentLedger.length : filteredPayments.length;
  const totalPages = Math.max(1, Math.ceil(activeListLength / PAGE_SIZE));
  const paginatedStudents = studentLedger.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const paginatedPayments = filteredPayments.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [activeTab, search, monthFilter, statusFilter]);

  const openRecordModal = (preselectedStudent?: Student) => {
    const defaultFee = preselectedStudent?.monthlyFee || 6800;
    setFormState({
      studentId: preselectedStudent ? String(preselectedStudent.id) : '',
      billingMonth: new Date().toISOString().slice(0, 7),
      amount: defaultFee,
      paidAmount: defaultFee,
      paymentDate: new Date().toISOString().slice(0, 10),
      paymentMethod: 'UPI',
      transactionRef: '',
      notes: '',
    });
    setModalOpen(true);
  };

  const handleStudentChange = (nextStudentId: string) => {
    const st = students.find((s) => String(s.id) === nextStudentId);
    const suggestedFee = st?.monthlyFee || formState.amount;
    setFormState((prev) => ({
      ...prev,
      studentId: nextStudentId,
      amount: suggestedFee,
      paidAmount: Math.min(prev.paidAmount, suggestedFee),
    }));
  };

  const formBalance = Math.max(0, formState.amount - formState.paidAmount);
  const formAutoStatus: FeePayment['status'] =
    formState.paidAmount >= formState.amount
      ? 'Paid'
      : formState.paidAmount > 0
        ? 'Partial'
        : 'Pending';

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formState.paidAmount > formState.amount) {
      showToast('Amount paid cannot exceed total fee amount.', 'error');
      return;
    }
    setSaving(true);
    try {
      await api.post('/fees', {
        studentId: Number(formState.studentId),
        billingMonth: formState.billingMonth,
        amount: formState.amount,
        paidAmount: formState.paidAmount,
        paymentDate: formState.paymentDate,
        paymentMethod: formState.paymentMethod,
        transactionRef: formState.transactionRef || undefined,
        status: formAutoStatus,
        notes: formState.notes || undefined,
      });
      showToast('Hostel fee record saved successfully');
      setModalOpen(false);
      await loadData();
    } catch (err) {
      showToast(extractApiError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const openUpdatePaymentModal = (payment: FeePayment) => {
    setUpdateTarget(payment);
    setAdditionalPaid(payment.balanceAmount);
    setUpdateMethod(payment.paymentMethod);
    setUpdateDate(new Date().toISOString().slice(0, 10));
    setUpdateNotes(payment.notes || '');
  };

  const handleApplyAdditionalPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!updateTarget) return;
    if (additionalPaid <= 0) {
      showToast('Please enter an amount greater than ₹0.', 'error');
      return;
    }
    if (additionalPaid > updateTarget.balanceAmount) {
      showToast(
        `Payment exceeds remaining balance of ${formatINR(updateTarget.balanceAmount)}.`,
        'error'
      );
      return;
    }
    setUpdatingPayment(true);
    try {
      await api.patch(`/fees/${updateTarget.id}`, {
        additionalPaidAmount: additionalPaid,
        paymentDate: updateDate,
        paymentMethod: updateMethod,
        notes: updateNotes,
      });
      showToast(`Recorded ${formatINR(additionalPaid)} payment for ${updateTarget.studentName}`);
      setUpdateTarget(null);
      await loadData();
    } catch (err) {
      showToast(extractApiError(err), 'error');
    } finally {
      setUpdatingPayment(false);
    }
  };

  const handleMarkPaid = async (payment: FeePayment) => {
    try {
      await api.patch(`/fees/${payment.id}`, {
        status: 'Paid',
        paidAmount: payment.amount,
        paymentDate: new Date().toISOString().slice(0, 10),
      });
      showToast(`Marked ${payment.transactionRef} as fully Paid`);
      await loadData();
    } catch (err) {
      showToast(extractApiError(err), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Fee Management"
        subtitle="Track total hostel fees per student, record how much each resident has paid, monitor remaining balances, and issue receipts."
        actions={
          <button
            type="button"
            onClick={() => openRecordModal()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Fee / Payment
          </button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={loadData} />}

      {/* Financial Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Total Fees Billed</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {formatINR(totalBilled)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Total Amount Paid</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-emerald-700">
            {formatINR(totalCollected)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Remaining Balance Due</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-amber-700">
            {formatINR(totalPending)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Fee Records</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {payments.length}
          </p>
        </div>
      </div>

      {/* View Switcher + Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setActiveTab('students')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'students'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Student Fee Ledger ({students.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('transactions')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'transactions'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            Payment Transactions ({payments.length})
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 flex-1 lg:max-w-2xl">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                activeTab === 'students'
                  ? 'Search student by name, USN, or room...'
                  : 'Search by student name, USN, or receipt ref...'
              }
              className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
            />
          </div>
          {activeTab === 'transactions' && (
            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
            >
              <option value="ALL">All Months</option>
              {months.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          )}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
          >
            <option value="ALL">All Statuses</option>
            <option value="Paid">Paid</option>
            <option value="Partial">Partial</option>
            <option value="Pending">Pending</option>
            {activeTab === 'students' && <option value="Not Billed">Not Billed</option>}
          </select>
        </div>
      </div>

      {/* Main Content */}
      {loading ? (
        <TableSkeleton rows={6} cols={7} />
      ) : activeTab === 'students' ? (
        studentLedger.length === 0 ? (
          <EmptyState
            title="No students found"
            description="Adjust your search filter or register students first to track their hostel fees."
          />
        ) : (
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4">Student</th>
                    <th className="py-3 px-4">Room &amp; Tariff</th>
                    <th className="py-3 px-4 text-right">Total Fee</th>
                    <th className="py-3 px-4 text-right">Amount Paid</th>
                    <th className="py-3 px-4 text-right">Balance Due</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {paginatedStudents.map((row) => (
                    <tr key={row.student.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-medium text-slate-900">{row.student.fullName}</div>
                        <div className="font-mono text-xs text-slate-500 tabular-nums">
                          {row.student.usn} · {row.student.department}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-xs">
                        {row.student.roomNumber ? (
                          <div>
                            <span className="font-mono font-medium text-slate-900">
                              Room {row.student.roomNumber}
                            </span>
                            <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                              {row.student.monthlyFee
                                ? `${formatINR(row.student.monthlyFee)}/mo`
                                : '—'}
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400">Unassigned</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatINR(row.totalFee)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                        {formatINR(row.totalPaid)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                        <span className={row.balanceDue > 0 ? 'text-amber-700' : 'text-slate-400'}>
                          {formatINR(row.balanceDue)}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <StatusText status={row.derivedStatus} />
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openRecordModal(row.student)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-md whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Add Fee / Payment
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={page}
              totalPages={totalPages}
              totalItems={studentLedger.length}
              pageSize={PAGE_SIZE}
              onPageChange={setPage}
            />
          </div>
        )
      ) : filteredPayments.length === 0 ? (
        <EmptyState
          title="No fee payment records yet"
          description="Add a student's hostel fee and record how much they paid to start building the fee ledger."
          action={
            <button
              type="button"
              onClick={() => openRecordModal()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
            >
              <Plus className="w-4 h-4" />
              Add First Fee Payment
            </button>
          }
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Transaction Ref</th>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Month</th>
                  <th className="py-3 px-4 text-right">Total Fee</th>
                  <th className="py-3 px-4 text-right">Paid</th>
                  <th className="py-3 px-4 text-right">Balance Due</th>
                  <th className="py-3 px-4">Method &amp; Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {paginatedPayments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                      {p.transactionRef}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-medium text-slate-900">{p.studentName}</div>
                      <div className="font-mono text-xs text-slate-500 tabular-nums">
                        {p.studentUsn} {p.roomNumber ? `· ${p.roomNumber}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {p.billingMonth}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatINR(p.amount)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                      {formatINR(p.paidAmount)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                      <span className={p.balanceAmount > 0 ? 'text-amber-700' : 'text-slate-400'}>
                        {formatINR(p.balanceAmount)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      <div>{p.paymentMethod}</div>
                      <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                        {p.paymentDate}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <StatusText status={p.status} />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {p.balanceAmount > 0 && (
                          <>
                            <button
                              type="button"
                              onClick={() => openUpdatePaymentModal(p)}
                              title="Record additional payment"
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 rounded-md whitespace-nowrap"
                            >
                              <Wallet className="w-3.5 h-3.5" />
                              Add Paid
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleMarkPaid(p)}
                              title="Mark full balance as Paid"
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-md whitespace-nowrap"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Mark Paid
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => setReceiptTarget(p)}
                          title="View Receipt"
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-md whitespace-nowrap"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          Receipt
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar
            page={page}
            totalPages={totalPages}
            totalItems={filteredPayments.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* Record Fee / Payment Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Add Hostel Fee & Amount Paid"
        subtitle="Enter the total hostel fee and how much the student paid. Remaining balance and status are calculated automatically."
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Student</label>
            <select
              required
              value={formState.studentId}
              onChange={(e) => handleStudentChange(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
            >
              <option value="">Select student...</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} ({s.usn}) {s.roomNumber ? `— Room ${s.roomNumber}` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Total Fee Amount (INR)
              </label>
              <input
                type="number"
                min={100}
                max={500000}
                required
                value={formState.amount}
                onChange={(e) => {
                  const nextTotal = Math.max(0, Number(e.target.value));
                  setFormState((prev) => ({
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
                <div className="flex items-center gap-1.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setFormState((prev) => ({ ...prev, paidAmount: prev.amount }))}
                    className="text-emerald-700 hover:underline font-medium"
                  >
                    Full
                  </button>
                  <span className="text-slate-300">|</span>
                  <button
                    type="button"
                    onClick={() =>
                      setFormState((prev) => ({ ...prev, paidAmount: Math.round(prev.amount / 2) }))
                    }
                    className="text-slate-600 hover:underline"
                  >
                    50%
                  </button>
                  <span className="text-slate-300">|</span>
                  <button
                    type="button"
                    onClick={() => setFormState((prev) => ({ ...prev, paidAmount: 0 }))}
                    className="text-amber-700 hover:underline"
                  >
                    ₹0
                  </button>
                </div>
              </div>
              <input
                type="number"
                min={0}
                max={formState.amount}
                required
                value={formState.paidAmount}
                onChange={(e) =>
                  setFormState({ ...formState, paidAmount: Math.max(0, Number(e.target.value)) })
                }
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          {/* Live Fee Breakdown Readout */}
          <div className="grid grid-cols-3 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs">
            <div>
              <p className="text-slate-500">Total Fee</p>
              <p className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                {formatINR(formState.amount)}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Paid Now</p>
              <p className="mt-0.5 font-mono font-semibold text-emerald-700 tabular-nums">
                {formatINR(formState.paidAmount)}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Balance ({formAutoStatus})</p>
              <p
                className={`mt-0.5 font-mono font-semibold tabular-nums ${
                  formBalance > 0 ? 'text-amber-700' : 'text-emerald-700'
                }`}
              >
                {formatINR(formBalance)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Billing Month (YYYY-MM)
              </label>
              <input
                type="month"
                required
                value={formState.billingMonth}
                onChange={(e) => setFormState({ ...formState, billingMonth: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Payment Date</label>
              <input
                type="date"
                required
                value={formState.paymentDate}
                onChange={(e) => setFormState({ ...formState, paymentDate: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Payment Method
              </label>
              <select
                value={formState.paymentMethod}
                onChange={(e) =>
                  setFormState({
                    ...formState,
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
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Transaction Reference (Optional)
              </label>
              <input
                type="text"
                placeholder="Auto-generated if empty"
                value={formState.transactionRef}
                onChange={(e) => setFormState({ ...formState, transactionRef: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
            <input
              type="text"
              value={formState.notes}
              onChange={(e) => setFormState({ ...formState, notes: e.target.value })}
              placeholder="e.g. Semester hostel fee / 1st installment"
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
              disabled={saving || !formState.studentId}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
            >
              {saving ? 'Saving...' : 'Save Fee Record'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Additional Payment Modal */}
      <Modal
        open={Boolean(updateTarget)}
        onClose={() => setUpdateTarget(null)}
        title="Record Balance Payment"
        subtitle={
          updateTarget
            ? `${updateTarget.studentName} (${updateTarget.studentUsn}) · Ref ${updateTarget.transactionRef}`
            : undefined
        }
        maxWidthClass="max-w-md"
      >
        {updateTarget && (
          <form onSubmit={handleApplyAdditionalPayment} className="space-y-4">
            <div className="grid grid-cols-3 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs">
              <div>
                <p className="text-slate-500">Total Fee</p>
                <p className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                  {formatINR(updateTarget.amount)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Already Paid</p>
                <p className="mt-0.5 font-mono font-semibold text-emerald-700 tabular-nums">
                  {formatINR(updateTarget.paidAmount)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Balance Due</p>
                <p className="mt-0.5 font-mono font-semibold text-amber-700 tabular-nums">
                  {formatINR(updateTarget.balanceAmount)}
                </p>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-slate-700">
                  Additional Amount Paid Now (INR)
                </label>
                <button
                  type="button"
                  onClick={() => setAdditionalPaid(updateTarget.balanceAmount)}
                  className="text-[11px] font-medium text-emerald-700 hover:underline"
                >
                  Pay Full Balance
                </button>
              </div>
              <input
                type="number"
                min={1}
                max={updateTarget.balanceAmount}
                required
                value={additionalPaid}
                onChange={(e) => setAdditionalPaid(Math.max(0, Number(e.target.value)))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
              <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                New total paid: {formatINR(updateTarget.paidAmount + additionalPaid)} · Remaining:{' '}
                {formatINR(Math.max(0, updateTarget.balanceAmount - additionalPaid))}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Payment Date
                </label>
                <input
                  type="date"
                  required
                  value={updateDate}
                  onChange={(e) => setUpdateDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Method</label>
                <select
                  value={updateMethod}
                  onChange={(e) =>
                    setUpdateMethod(e.target.value as FeePayment['paymentMethod'])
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
                value={updateNotes}
                onChange={(e) => setUpdateNotes(e.target.value)}
                placeholder="e.g. Second installment received"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setUpdateTarget(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={updatingPayment}
                className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
              >
                {updatingPayment ? 'Updating...' : 'Record Payment'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Official Receipt Modal */}
      <Modal
        open={Boolean(receiptTarget)}
        onClose={() => setReceiptTarget(null)}
        title="Hostel Fee Payment Receipt"
        subtitle="GM University · GMU Stay Accounts & Hostel Administration"
      >
        {receiptTarget && (
          <div className="space-y-5">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-lg overflow-hidden bg-[#5A181F] border border-amber-700/30 shrink-0">
                  <img
                    src="/assets/aistudio/image_7c0c318b.png"
                    alt="GM University Emblem"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div>
                  <p className="text-xs text-slate-500">GM University · Receipt Ref</p>
                  <p className="font-mono text-base font-semibold text-slate-900">
                    {receiptTarget.transactionRef}
                  </p>
                </div>
              </div>
              <StatusText status={receiptTarget.status} />
            </div>

            <dl className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Student Name</dt>
                <dd className="mt-0.5 font-medium text-slate-900">{receiptTarget.studentName}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">USN</dt>
                <dd className="mt-0.5 font-mono text-slate-900">{receiptTarget.studentUsn}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Room Number</dt>
                <dd className="mt-0.5 font-mono text-slate-900">
                  {receiptTarget.roomNumber || 'Unassigned'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Billing Cycle</dt>
                <dd className="mt-0.5 font-mono text-slate-900">{receiptTarget.billingMonth}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Payment Method</dt>
                <dd className="mt-0.5 text-slate-900">{receiptTarget.paymentMethod}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Payment Date</dt>
                <dd className="mt-0.5 font-mono text-slate-900">{receiptTarget.paymentDate}</dd>
              </div>
            </dl>

            <div className="pt-4 border-t border-slate-200 space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Total Hostel Fee</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatINR(receiptTarget.amount)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Amount Paid</span>
                <span className="font-mono text-lg font-semibold text-emerald-700 tabular-nums">
                  {formatINR(receiptTarget.paidAmount)}
                </span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <span className="font-medium text-slate-700">Balance Remaining</span>
                <span
                  className={`font-mono text-base font-semibold tabular-nums ${
                    receiptTarget.balanceAmount > 0 ? 'text-amber-700' : 'text-slate-500'
                  }`}
                >
                  {formatINR(receiptTarget.balanceAmount)}
                </span>
              </div>
            </div>

            {receiptTarget.notes && (
              <p className="text-xs text-slate-500">Notes: {receiptTarget.notes}</p>
            )}

            <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-100 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0F1D3A] hover:bg-slate-800 rounded-lg"
              >
                <Printer className="w-4 h-4" />
                Print Receipt
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
