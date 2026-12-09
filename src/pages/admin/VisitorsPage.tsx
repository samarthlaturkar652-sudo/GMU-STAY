import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { Plus, Search, Check, X, LogOut } from 'lucide-react';
import { api, extractApiError } from '../../lib/api.ts';
import { Student, Visitor } from '../../types/hostel.ts';
import { useToast } from '../../context/ToastContext.tsx';
import {
  EmptyState,
  ErrorBanner,
  Modal,
  PageHeader,
  PaginationBar,
  StatusText,
  TableSkeleton,
} from '../../components/ui/CommonUI.tsx';

const PAGE_SIZE = 8;

function currentLocalDateTime(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(
    now.getHours()
  )}:${pad(now.getMinutes())}`;
}

export const VisitorsPage: React.FC = () => {
  const { showToast } = useToast();
  const [visitors, setVisitors] = useState<Visitor[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [formState, setFormState] = useState({
    visitorName: '',
    visitorPhone: '',
    studentId: '',
    purpose: '',
    entryTime: currentLocalDateTime(),
    approvalStatus: 'Approved' as Visitor['approvalStatus'],
  });
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [vRes, sRes] = await Promise.all([
        api.get<Visitor[]>('/visitors'),
        api.get<Student[]>('/students'),
      ]);
      setVisitors(vRes.data);
      setStudents(sRes.data);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visitors.filter((v) => {
      if (statusFilter !== 'ALL' && v.approvalStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        v.visitorName.toLowerCase().includes(q) ||
        v.visitorPhone.toLowerCase().includes(q) ||
        v.studentName.toLowerCase().includes(q) ||
        v.purpose.toLowerCase().includes(q)
      );
    });
  }, [visitors, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/visitors', {
        ...formState,
        studentId: Number(formState.studentId),
      });
      showToast(`Logged visitor entry for ${formState.visitorName}`);
      setModalOpen(false);
      setFormState({
        visitorName: '',
        visitorPhone: '',
        studentId: '',
        purpose: '',
        entryTime: currentLocalDateTime(),
        approvalStatus: 'Approved',
      });
      await loadData();
    } catch (err) {
      showToast(extractApiError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (
    visitor: Visitor,
    nextStatus: Visitor['approvalStatus'],
    recordExit = false
  ) => {
    try {
      await api.patch(`/visitors/${visitor.id}`, {
        approvalStatus: nextStatus,
        ...(recordExit ? { exitTime: currentLocalDateTime() } : {}),
      });
      showToast(`Visitor ${visitor.visitorName} marked as ${nextStatus}`);
      await loadData();
    } catch (err) {
      showToast(extractApiError(err), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Visitor Management"
        subtitle="Track hostel gate visitor logs, warden approvals, entry timestamps, and check-out times."
        actions={
          <button
            type="button"
            onClick={() => {
              setFormState((p) => ({ ...p, entryTime: currentLocalDateTime() }));
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Log Visitor Entry
          </button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={loadData} />}

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by visitor name, phone, student, or purpose..."
            className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
        >
          <option value="ALL">All Statuses</option>
          <option value="Pending">Pending</option>
          <option value="Approved">Approved</option>
          <option value="Checked Out">Checked Out</option>
          <option value="Rejected">Rejected</option>
        </select>
      </div>

      {loading ? (
        <TableSkeleton rows={5} cols={7} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No visitor records found"
          description="Log a new visitor entry at the hostel gate to begin tracking."
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Visitor</th>
                  <th className="py-3 px-4">Student Visited</th>
                  <th className="py-3 px-4">Purpose</th>
                  <th className="py-3 px-4">Entry Time</th>
                  <th className="py-3 px-4">Exit Time</th>
                  <th className="py-3 px-4">Approval</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {paginated.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-medium text-slate-900">{v.visitorName}</div>
                      <div className="font-mono text-xs text-slate-500 tabular-nums">
                        {v.visitorPhone}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="text-slate-900 font-medium">{v.studentName}</div>
                      <div className="font-mono text-xs text-slate-500">
                        {v.studentUsn} {v.roomNumber ? `· ${v.roomNumber}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 max-w-xs truncate">
                      {v.purpose}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {v.entryTime}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {v.exitTime || '—'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <StatusText status={v.approvalStatus} />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {v.approvalStatus === 'Pending' && (
                          <>
                            <button
                              type="button"
                              onClick={() => void updateStatus(v, 'Approved')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-md"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => void updateStatus(v, 'Rejected')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-md"
                            >
                              <X className="w-3.5 h-3.5" />
                              Reject
                            </button>
                          </>
                        )}
                        {v.approvalStatus === 'Approved' && !v.exitTime && (
                          <button
                            type="button"
                            onClick={() => void updateStatus(v, 'Checked Out', true)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-md"
                          >
                            <LogOut className="w-3.5 h-3.5" />
                            Check Out
                          </button>
                        )}
                        {(v.approvalStatus === 'Checked Out' ||
                          v.approvalStatus === 'Rejected') && (
                          <span className="text-xs text-slate-400">Closed</span>
                        )}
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

      {/* Log Visitor Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record Visitor Entry"
        subtitle="Enter visitor identity and host resident details."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Visitor Name</label>
              <input
                type="text"
                required
                value={formState.visitorName}
                onChange={(e) => setFormState({ ...formState, visitorName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Visitor Phone
              </label>
              <input
                type="text"
                required
                value={formState.visitorPhone}
                onChange={(e) => setFormState({ ...formState, visitorPhone: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Student Being Visited
            </label>
            <select
              required
              value={formState.studentId}
              onChange={(e) => setFormState({ ...formState, studentId: e.target.value })}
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
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Purpose of Visit
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Parent visit, courier handover"
              value={formState.purpose}
              onChange={(e) => setFormState({ ...formState, purpose: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Entry Date &amp; Time
              </label>
              <input
                type="text"
                required
                value={formState.entryTime}
                onChange={(e) => setFormState({ ...formState, entryTime: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Approval Status
              </label>
              <select
                value={formState.approvalStatus}
                onChange={(e) =>
                  setFormState({
                    ...formState,
                    approvalStatus: e.target.value as Visitor['approvalStatus'],
                  })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              >
                <option value="Pending">Pending</option>
                <option value="Approved">Approved</option>
              </select>
            </div>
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
              {saving ? 'Logging...' : 'Save Visitor Entry'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
