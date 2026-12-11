import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { PackageSearch, Plus, Search } from 'lucide-react';
import { api, extractApiError } from '../../lib/api.ts';
import {
  LostItemCategory,
  LostItemRecord,
  LostItemStatus,
  Student,
} from '../../types/hostel.ts';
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

const CATEGORIES: LostItemCategory[] = [
  'Electronics',
  'ID / Documents',
  'Keys & Wallet',
  'Books & Stationery',
  'Clothing & Accessories',
  'Cash / Valuables',
  'Other',
];

export const LostItemsPage: React.FC = () => {
  const { showToast } = useToast();
  const [items, setItems] = useState<LostItemRecord[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [page, setPage] = useState(1);

  const [manageTarget, setManageTarget] = useState<LostItemRecord | null>(null);
  const [manageForm, setManageForm] = useState({
    status: 'Searching' as LostItemStatus,
    foundLocation: '',
    wardenRemarks: '',
  });
  const [savingManage, setSavingManage] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    studentId: '',
    itemName: '',
    category: 'Electronics' as LostItemCategory,
    description: '',
    lastSeenLocation: '',
    lostDate: new Date().toISOString().slice(0, 10),
  });
  const [creating, setCreating] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [itemsRes, studentsRes] = await Promise.all([
        api.get<LostItemRecord[]>('/lost-items'),
        api.get<Student[]>('/students'),
      ]);
      setItems(itemsRes.data);
      setStudents(studentsRes.data);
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
    return items.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.itemName.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.studentName.toLowerCase().includes(q) ||
        (item.roomNumber || '').toLowerCase().includes(q) ||
        item.lastSeenLocation.toLowerCase().includes(q)
      );
    });
  }, [items, search, statusFilter, categoryFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, categoryFilter]);

  const counts = useMemo(() => {
    return {
      total: items.length,
      open: items.filter((i) => i.status === 'Reported' || i.status === 'Searching').length,
      found: items.filter((i) => i.status === 'Found').length,
      returned: items.filter((i) => i.status === 'Returned').length,
    };
  }, [items]);

  const openManage = (item: LostItemRecord) => {
    setManageTarget(item);
    setManageForm({
      status: item.status,
      foundLocation: item.foundLocation || '',
      wardenRemarks: item.wardenRemarks || '',
    });
  };

  const handleSaveManage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manageTarget) return;
    setSavingManage(true);
    try {
      await api.patch(`/lost-items/${manageTarget.id}`, {
        status: manageForm.status,
        foundLocation: manageForm.foundLocation.trim() || null,
        wardenRemarks: manageForm.wardenRemarks.trim() || null,
      });
      showToast(`Lost item #${manageTarget.id} marked as ${manageForm.status}`);
      setManageTarget(null);
      await loadData();
    } catch (err) {
      showToast(extractApiError(err), 'error');
    } finally {
      setSavingManage(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      await api.post('/lost-items', {
        ...createForm,
        studentId: Number(createForm.studentId),
      });
      showToast('Lost item report logged');
      setCreateOpen(false);
      setCreateForm({
        studentId: '',
        itemName: '',
        category: 'Electronics',
        description: '',
        lastSeenLocation: '',
        lostDate: new Date().toISOString().slice(0, 10),
      });
      await loadData();
    } catch (err) {
      showToast(extractApiError(err), 'error');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Lost & Found Register"
        subtitle="Track items reported missing from hostel rooms, coordinate security checks, and record handovers."
        actions={
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Log Lost Item
          </button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={loadData} />}

      {/* KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs text-slate-500">Total Reports</p>
          <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {counts.total}
          </p>
          <p className="mt-1 text-xs text-slate-500">All room &amp; hostel reports</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs text-slate-500">Active Search</p>
          <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-amber-700">
            {counts.open}
          </p>
          <p className="mt-1 text-xs text-slate-500">Reported or searching</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs text-slate-500">Found &amp; At Desk</p>
          <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-emerald-700">
            {counts.found}
          </p>
          <p className="mt-1 text-xs text-slate-500">Ready for resident pickup</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs text-slate-500">Returned to Owner</p>
          <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {counts.returned}
          </p>
          <p className="mt-1 text-xs text-slate-500">Closed &amp; verified handovers</p>
        </div>
      </section>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by item name, student, room, or location..."
            className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
        >
          <option value="ALL">All Categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
        >
          <option value="ALL">All Statuses</option>
          <option value="Reported">Reported</option>
          <option value="Searching">Searching</option>
          <option value="Found">Found</option>
          <option value="Returned">Returned</option>
        </select>
      </div>

      {loading ? (
        <TableSkeleton rows={5} cols={6} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No lost item reports found"
          description="Lost item reports submitted by residents from their rooms will appear here for warden and security follow-up."
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">ID</th>
                  <th className="py-3 px-4">Item &amp; Details</th>
                  <th className="py-3 px-4">Resident / Room</th>
                  <th className="py-3 px-4">Last Seen &amp; Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {paginated.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      #{item.id}
                    </td>
                    <td className="py-3 px-4 max-w-md">
                      <div className="font-medium text-slate-900">{item.itemName}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {item.category} · {item.description}
                      </div>
                      {item.foundLocation && (
                        <div className="text-xs text-emerald-700 mt-1">
                          Found at: {item.foundLocation}
                        </div>
                      )}
                      {item.wardenRemarks && (
                        <div className="text-xs text-slate-600 mt-0.5">
                          Remarks: {item.wardenRemarks}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      <div className="font-medium text-slate-900">{item.studentName}</div>
                      <div className="font-mono text-slate-500">
                        {item.roomNumber || 'Unassigned'} · {item.studentUsn}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div className="text-slate-800">{item.lastSeenLocation}</div>
                      <div className="font-mono text-slate-500 tabular-nums mt-0.5">
                        {item.lostDate}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <StatusText status={item.status} />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openManage(item)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 bg-white hover:bg-slate-50 rounded-md"
                      >
                        <PackageSearch className="w-3.5 h-3.5" />
                        Update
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
            totalItems={filtered.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* Update Lost Item Modal */}
      <Modal
        open={Boolean(manageTarget)}
        onClose={() => setManageTarget(null)}
        title={`Update Lost Item #${manageTarget?.id ?? ''}`}
        subtitle={manageTarget ? `${manageTarget.itemName} · ${manageTarget.studentName}` : undefined}
      >
        <form onSubmit={handleSaveManage} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
            <select
              value={manageForm.status}
              onChange={(e) =>
                setManageForm({ ...manageForm, status: e.target.value as LostItemStatus })
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
            >
              <option value="Reported">Reported</option>
              <option value="Searching">Searching</option>
              <option value="Found">Found</option>
              <option value="Returned">Returned</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Found Location / Desk Pickup Point
            </label>
            <input
              type="text"
              value={manageForm.foundLocation}
              onChange={(e) => setManageForm({ ...manageForm, foundLocation: e.target.value })}
              placeholder="e.g. Warden Office Lost & Found Locker / Found near Block A Lobby"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Warden / Security Remarks
            </label>
            <textarea
              rows={3}
              value={manageForm.wardenRemarks}
              onChange={(e) => setManageForm({ ...manageForm, wardenRemarks: e.target.value })}
              placeholder="CCTV check notes, housekeeping update, or handover confirmation..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
            />
          </div>
          <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setManageTarget(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingManage}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
            >
              {savingManage ? 'Saving...' : 'Save Update'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Log Lost Item Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Log Missing Room Item"
        subtitle="Record an item reported missing by a resident."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Resident</label>
            <select
              required
              value={createForm.studentId}
              onChange={(e) => setCreateForm({ ...createForm, studentId: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
            >
              <option value="">Select resident...</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} ({s.usn}) {s.roomNumber ? `— Room ${s.roomNumber}` : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Item Name</label>
              <input
                type="text"
                required
                value={createForm.itemName}
                onChange={(e) => setCreateForm({ ...createForm, itemName: e.target.value })}
                placeholder="e.g. AirPods Pro Case / Laptop Charger"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <select
                value={createForm.category}
                onChange={(e) =>
                  setCreateForm({ ...createForm, category: e.target.value as LostItemCategory })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Last Seen Location
              </label>
              <input
                type="text"
                required
                value={createForm.lastSeenLocation}
                onChange={(e) => setCreateForm({ ...createForm, lastSeenLocation: e.target.value })}
                placeholder="e.g. Room A-204 Study Table"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Date Lost</label>
              <input
                type="date"
                required
                value={createForm.lostDate}
                onChange={(e) => setCreateForm({ ...createForm, lostDate: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Item Description &amp; Identifying Marks
            </label>
            <textarea
              rows={3}
              required
              value={createForm.description}
              onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
              placeholder="Color, brand, serial details, or any identifying stickers..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
            />
          </div>
          <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating || !createForm.studentId}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
            >
              {creating ? 'Submitting...' : 'Submit Report'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
