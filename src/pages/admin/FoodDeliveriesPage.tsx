import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCheck, Plus, Search, ShieldCheck, Truck } from 'lucide-react';
import { api, extractApiError } from '../../lib/api.ts';
import {
  FoodDeliveryPlatform,
  FoodDeliveryRecord,
  FoodDeliveryStatus,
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

const PLATFORMS: FoodDeliveryPlatform[] = [
  'Swiggy',
  'Zomato',
  'Dominos',
  'Blinkit / Instamart',
  'Local Restaurant',
  'Other',
];

export const FoodDeliveriesPage: React.FC = () => {
  const { showToast } = useToast();
  const [deliveries, setDeliveries] = useState<FoodDeliveryRecord[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);

  const [manageTarget, setManageTarget] = useState<FoodDeliveryRecord | null>(null);
  const [manageForm, setManageForm] = useState({
    status: 'Arrived at Gate' as FoodDeliveryStatus,
    securityGuardName: '',
    gateReceivedAt: '',
    deliveredAt: '',
    securityNotes: '',
  });
  const [savingManage, setSavingManage] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    studentId: '',
    platform: 'Swiggy' as FoodDeliveryPlatform,
    restaurantName: '',
    orderReference: '',
    itemsSummary: '',
    expectedTime: '08:30 PM',
    deliveryPersonContact: '',
    paymentMode: 'Prepaid' as 'Prepaid' | 'Cash on Delivery',
    deliveryInstructions: '',
  });
  const [creating, setCreating] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dRes, sRes] = await Promise.all([
        api.get<FoodDeliveryRecord[]>('/food-deliveries'),
        api.get<Student[]>('/students'),
      ]);
      setDeliveries(dRes.data);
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
    return deliveries.filter((d) => {
      if (statusFilter !== 'ALL' && d.status !== statusFilter) return false;
      if (!q) return true;
      return (
        d.studentName.toLowerCase().includes(q) ||
        (d.roomNumber || '').toLowerCase().includes(q) ||
        d.restaurantName.toLowerCase().includes(q) ||
        d.platform.toLowerCase().includes(q) ||
        d.orderReference.toLowerCase().includes(q) ||
        d.itemsSummary.toLowerCase().includes(q)
      );
    });
  }, [deliveries, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter]);

  const counts = useMemo(
    () => ({
      ordered: deliveries.filter((d) => d.status === 'Ordered').length,
      atGate: deliveries.filter((d) => d.status === 'Arrived at Gate').length,
      outForRoom: deliveries.filter((d) => d.status === 'Out for Room Delivery').length,
      delivered: deliveries.filter((d) => d.status === 'Delivered to Room').length,
    }),
    [deliveries]
  );

  const quickAdvanceStatus = async (
    order: FoodDeliveryRecord,
    nextStatus: FoodDeliveryStatus
  ) => {
    try {
      await api.patch(`/food-deliveries/${order.id}`, {
        status: nextStatus,
        securityGuardName: order.securityGuardName || 'Main Gate Security Desk',
      });
      showToast(
        `Order #${order.orderReference} for Room ${order.roomNumber || 'Resident'} marked as ${nextStatus}`
      );
      await loadData();
    } catch (err) {
      showToast(extractApiError(err), 'error');
    }
  };

  const openManage = (order: FoodDeliveryRecord) => {
    setManageTarget(order);
    setManageForm({
      status: order.status,
      securityGuardName: order.securityGuardName || '',
      gateReceivedAt: order.gateReceivedAt || '',
      deliveredAt: order.deliveredAt || '',
      securityNotes: order.securityNotes || '',
    });
  };

  const handleSaveManage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manageTarget) return;
    setSavingManage(true);
    try {
      await api.patch(`/food-deliveries/${manageTarget.id}`, {
        status: manageForm.status,
        securityGuardName: manageForm.securityGuardName.trim() || null,
        gateReceivedAt: manageForm.gateReceivedAt.trim() || undefined,
        deliveredAt: manageForm.deliveredAt.trim() || undefined,
        securityNotes: manageForm.securityNotes.trim() || null,
      });
      showToast(`Delivery #${manageTarget.id} updated to ${manageForm.status}`);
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
      await api.post('/food-deliveries', {
        ...createForm,
        studentId: Number(createForm.studentId),
        deliveryPersonContact: createForm.deliveryPersonContact.trim() || null,
        deliveryInstructions: createForm.deliveryInstructions.trim() || null,
      });
      showToast('Food delivery order registered for gate security handoff');
      setCreateOpen(false);
      setCreateForm({
        studentId: '',
        platform: 'Swiggy',
        restaurantName: '',
        orderReference: '',
        itemsSummary: '',
        expectedTime: '08:30 PM',
        deliveryPersonContact: '',
        paymentMode: 'Prepaid',
        deliveryInstructions: '',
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
        title="Security Food Delivery Desk"
        subtitle="Receive pre-registered student food orders at the hostel gate and dispatch security staff to deliver directly to rooms."
        actions={
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Log Order at Gate
          </button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={loadData} />}

      {/* KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs text-slate-500">Expected Incoming</p>
          <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {counts.ordered}
          </p>
          <p className="mt-1 text-xs text-slate-500">Pre-notified by residents</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs text-slate-500">Waiting at Main Gate</p>
          <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-amber-700">
            {counts.atGate}
          </p>
          <p className="mt-1 text-xs text-slate-500">Ready for security runner</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs text-slate-500">Out for Room Delivery</p>
          <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-amber-700">
            {counts.outForRoom}
          </p>
          <p className="mt-1 text-xs text-slate-500">Security escorting to room</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs text-slate-500">Delivered to Room</p>
          <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-emerald-700">
            {counts.delivered}
          </p>
          <p className="mt-1 text-xs text-slate-500">Completed room handoffs</p>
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
            placeholder="Search by student, room, restaurant, platform, or order ref..."
            className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
        >
          <option value="ALL">All Delivery Stages</option>
          <option value="Ordered">Ordered (Incoming)</option>
          <option value="Arrived at Gate">Arrived at Gate</option>
          <option value="Out for Room Delivery">Out for Room Delivery</option>
          <option value="Delivered to Room">Delivered to Room</option>
          <option value="Cancelled">Cancelled</option>
        </select>
      </div>

      {loading ? (
        <TableSkeleton rows={5} cols={6} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No food delivery entries in queue"
          description="When residents submit outside food order information, their room and order verification details appear here for security gate delivery."
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Order Details</th>
                  <th className="py-3 px-4">Resident &amp; Room</th>
                  <th className="py-3 px-4">Arrival &amp; Payment</th>
                  <th className="py-3 px-4">Security Handling</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Room Delivery Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {paginated.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4 max-w-xs">
                      <div className="font-medium text-slate-900">
                        {d.platform} · {d.restaurantName}
                      </div>
                      <div className="text-xs text-slate-600 mt-0.5">{d.itemsSummary}</div>
                      <div className="text-xs font-mono text-slate-500 mt-0.5">
                        Ref: {d.orderReference}
                        {d.deliveryPersonContact ? ` · Rider: ${d.deliveryPersonContact}` : ''}
                      </div>
                      {d.deliveryInstructions && (
                        <div className="text-xs text-amber-800 mt-1">
                          Note: {d.deliveryInstructions}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                      <div className="font-mono font-semibold text-slate-900">
                        {d.roomNumber
                          ? `Room ${d.roomNumber}${d.buildingBlock ? ` · ${d.buildingBlock}` : ''}`
                          : 'Room Unassigned'}
                      </div>
                      <div className="font-medium text-slate-800 mt-0.5">{d.studentName}</div>
                      <div className="font-mono text-slate-500">{d.studentPhone}</div>
                    </td>
                    <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                      <div className="font-mono text-slate-800 tabular-nums">
                        ETA: {d.expectedTime}
                      </div>
                      <div className="text-slate-500 mt-0.5">{d.paymentMode}</div>
                    </td>
                    <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                      <div className="text-slate-800">
                        {d.securityGuardName || 'Unassigned'}
                      </div>
                      <div className="font-mono text-slate-500 tabular-nums mt-0.5">
                        {d.gateReceivedAt ? `Gate: ${d.gateReceivedAt}` : 'Not at gate yet'}
                        {d.deliveredAt ? ` · Room: ${d.deliveredAt}` : ''}
                      </div>
                      {d.securityNotes && (
                        <div className="text-slate-500 truncate max-w-[180px] mt-0.5">
                          {d.securityNotes}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <StatusText status={d.status} />
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {d.status === 'Ordered' && (
                          <button
                            type="button"
                            onClick={() => quickAdvanceStatus(d, 'Arrived at Gate')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-[#0F1D3A] hover:bg-slate-800 rounded-md"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            At Gate
                          </button>
                        )}
                        {d.status === 'Arrived at Gate' && (
                          <button
                            type="button"
                            onClick={() => quickAdvanceStatus(d, 'Out for Room Delivery')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-amber-600 hover:bg-amber-700 rounded-md"
                          >
                            <Truck className="w-3.5 h-3.5" />
                            Send to Room
                          </button>
                        )}
                        {d.status === 'Out for Room Delivery' && (
                          <button
                            type="button"
                            onClick={() => quickAdvanceStatus(d, 'Delivered to Room')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-md"
                          >
                            <CheckCheck className="w-3.5 h-3.5" />
                            Delivered
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openManage(d)}
                          className="px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 bg-white hover:bg-slate-50 rounded-md"
                        >
                          Manage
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

      {/* Manage Security Delivery Modal */}
      <Modal
        open={Boolean(manageTarget)}
        onClose={() => setManageTarget(null)}
        title={`Security Dispatch · Ref ${manageTarget?.orderReference ?? ''}`}
        subtitle={
          manageTarget
            ? `${manageTarget.studentName} · Room ${manageTarget.roomNumber || 'Unassigned'} (${manageTarget.platform})`
            : undefined
        }
      >
        <form onSubmit={handleSaveManage} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Delivery Stage
              </label>
              <select
                value={manageForm.status}
                onChange={(e) =>
                  setManageForm({
                    ...manageForm,
                    status: e.target.value as FoodDeliveryStatus,
                  })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              >
                <option value="Ordered">Ordered</option>
                <option value="Arrived at Gate">Arrived at Gate</option>
                <option value="Out for Room Delivery">Out for Room Delivery</option>
                <option value="Delivered to Room">Delivered to Room</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Assigned Security Guard / Runner
              </label>
              <input
                type="text"
                value={manageForm.securityGuardName}
                onChange={(e) =>
                  setManageForm({ ...manageForm, securityGuardName: e.target.value })
                }
                placeholder="e.g. Guard Ramesh (Main Gate)"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Gate Received Time
              </label>
              <input
                type="text"
                value={manageForm.gateReceivedAt}
                onChange={(e) => setManageForm({ ...manageForm, gateReceivedAt: e.target.value })}
                placeholder="Auto-filled or e.g. 08:25 PM"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Room Delivered Time
              </label>
              <input
                type="text"
                value={manageForm.deliveredAt}
                onChange={(e) => setManageForm({ ...manageForm, deliveredAt: e.target.value })}
                placeholder="Auto-filled or e.g. 08:32 PM"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Security Notes
            </label>
            <textarea
              rows={3}
              value={manageForm.securityNotes}
              onChange={(e) => setManageForm({ ...manageForm, securityNotes: e.target.value })}
              placeholder="Package sealed check, handed to resident at door..."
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
              {savingManage ? 'Updating...' : 'Save Security Update'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Log Order at Gate Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Log Resident Food Delivery"
        subtitle="Register an incoming food parcel for security verification and room delivery."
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Platform</label>
              <select
                value={createForm.platform}
                onChange={(e) =>
                  setCreateForm({
                    ...createForm,
                    platform: e.target.value as FoodDeliveryPlatform,
                  })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              >
                {PLATFORMS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Restaurant / Store Name
              </label>
              <input
                type="text"
                required
                value={createForm.restaurantName}
                onChange={(e) => setCreateForm({ ...createForm, restaurantName: e.target.value })}
                placeholder="e.g. Empire Restaurant / Domino's"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Order ID / Last 4 Digits
              </label>
              <input
                type="text"
                required
                value={createForm.orderReference}
                onChange={(e) => setCreateForm({ ...createForm, orderReference: e.target.value })}
                placeholder="e.g. SWG-4821"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Expected Arrival
              </label>
              <input
                type="text"
                required
                value={createForm.expectedTime}
                onChange={(e) => setCreateForm({ ...createForm, expectedTime: e.target.value })}
                placeholder="e.g. 08:30 PM"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Payment Mode</label>
              <select
                value={createForm.paymentMode}
                onChange={(e) =>
                  setCreateForm({
                    ...createForm,
                    paymentMode: e.target.value as 'Prepaid' | 'Cash on Delivery',
                  })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              >
                <option value="Prepaid">Prepaid</option>
                <option value="Cash on Delivery">Cash on Delivery</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Items Summary</label>
            <input
              type="text"
              required
              value={createForm.itemsSummary}
              onChange={(e) => setCreateForm({ ...createForm, itemsSummary: e.target.value })}
              placeholder="e.g. 1 Paneer Biryani, 2 Butter Naan"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Delivery Partner Contact (Optional)
              </label>
              <input
                type="text"
                value={createForm.deliveryPersonContact}
                onChange={(e) =>
                  setCreateForm({ ...createForm, deliveryPersonContact: e.target.value })
                }
                placeholder="Name or phone if available"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Instructions for Security (Optional)
              </label>
              <input
                type="text"
                value={createForm.deliveryInstructions}
                onChange={(e) =>
                  setCreateForm({ ...createForm, deliveryInstructions: e.target.value })
                }
                placeholder="e.g. Call before knocking"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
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
              {creating ? 'Registering...' : 'Register Food Delivery'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
