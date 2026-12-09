import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { Plus, Receipt, Search, CheckCircle2, Printer } from 'lucide-react';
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

export const FeesPage: React.FC = () => {
  const { showToast } = useToast();
  const [payments, setPayments] = useState<FeePayment[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [monthFilter, setMonthFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [formState, setFormState] = useState({
    studentId: '',
    billingMonth: new Date().toISOString().slice(0, 7),
    amount: 9500,
    paymentDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'UPI' as FeePayment['paymentMethod'],
    transactionRef: '',
    status: 'Paid' as FeePayment['status'],
    notes: '',
  });
  const [saving, setSaving] = useState(false);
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      if (monthFilter !== 'ALL' && p.billingMonth !== monthFilter) return false;
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.studentName.toLowerCase().includes(q) ||
        p.studentUsn.toLowerCase().includes(q) ||
        p.transactionRef.toLowerCase().includes(q)
      );
    });
  }, [payments, search, monthFilter, statusFilter]);

  const totalCollected = useMemo(
    () => payments.filter((p) => p.status === 'Paid').reduce((sum, p) => sum + p.amount, 0),
    [payments]
  );
  const totalPending = useMemo(
    () => payments.filter((p) => p.status !== 'Paid').reduce((sum, p) => sum + p.amount, 0),
    [payments]
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [search, monthFilter, statusFilter]);

  const handleStudentChange = (nextStudentId: string) => {
    const st = students.find((s) => String(s.id) === nextStudentId);
    setFormState((prev) => ({
      ...prev,
      studentId: nextStudentId,
      amount: st?.monthlyFee || prev.amount,
    }));
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/fees', {
        ...formState,
        studentId: Number(formState.studentId),
      });
      showToast('Fee payment recorded successfully');
      setModalOpen(false);
      setFormState((prev) => ({ ...prev, studentId: '', transactionRef: '', notes: '' }));
      await loadData();
    } catch (err) {
      showToast(extractApiError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleMarkPaid = async (payment: FeePayment) => {
    try {
      await api.patch(`/fees/${payment.id}`, {
        status: 'Paid',
        paymentDate: new Date().toISOString().slice(0, 10),
      });
      showToast(`Marked ${payment.transactionRef} as Paid`);
      await loadData();
    } catch (err) {
      showToast(extractApiError(err), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Fee Management"
        subtitle="Record hostel fee payments, track pending dues, filter by billing cycle, and issue official receipts."
        actions={
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Record Payment
          </button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={loadData} />}

      {/* Financial Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Total Collected Fees</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-emerald-700">
            {formatINR(totalCollected)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Pending / Partial Dues</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-amber-700">
            {formatINR(totalPending)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Total Transactions</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {payments.length}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by student name, USN, or transaction ref..."
            className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
          />
        </div>
        <select
          value={monthFilter}
          onChange={(e) => setMonthFilter(e.target.value)}
          className="px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
        >
          <option value="ALL">All Billing Months</option>
          {months.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
        >
          <option value="ALL">All Statuses</option>
          <option value="Paid">Paid</option>
          <option value="Pending">Pending</option>
          <option value="Partial">Partial</option>
        </select>
      </div>

      {loading ? (
        <TableSkeleton rows={6} cols={8} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No fee payments found"
          description="Record a simulated hostel fee payment or adjust your billing filters."
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Transaction Ref</th>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Billing Month</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-4">Payment Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {paginated.map((p) => (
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
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {p.paymentMethod}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {p.paymentDate}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <StatusText status={p.status} />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {p.status !== 'Paid' && (
                          <button
                            type="button"
                            onClick={() => void handleMarkPaid(p)}
                            title="Mark as Paid"
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-md"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Mark Paid
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setReceiptTarget(p)}
                          title="View Receipt"
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-md"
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
            totalItems={filtered.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* Record Payment Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record Hostel Fee Payment"
        subtitle="Simulated payment entry — generates a unique receipt reference automatically if left blank."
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Amount (INR)</label>
              <input
                type="number"
                min={100}
                required
                value={formState.amount}
                onChange={(e) => setFormState({ ...formState, amount: Number(e.target.value) })}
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
              <select
                value={formState.status}
                onChange={(e) =>
                  setFormState({
                    ...formState,
                    status: e.target.value as FeePayment['status'],
                  })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              >
                <option value="Paid">Paid</option>
                <option value="Pending">Pending</option>
                <option value="Partial">Partial</option>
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
              placeholder="e.g. Semester hostel fee installment"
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
              {saving ? 'Recording...' : 'Save Payment'}
            </button>
          </div>
        </form>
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

            <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
              <span className="text-sm font-medium text-slate-600">Total Amount</span>
              <span className="text-2xl font-semibold font-mono tabular-nums text-emerald-700">
                {formatINR(receiptTarget.amount)}
              </span>
            </div>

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
