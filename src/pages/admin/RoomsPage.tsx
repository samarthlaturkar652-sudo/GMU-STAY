import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { Plus, Search, Pencil, Trash2 } from 'lucide-react';
import { api, extractApiError } from '../../lib/api.ts';
import { Room } from '../../types/hostel.ts';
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

const ROOM_TYPE_DEFAULTS: Record<
  Room['roomType'],
  { capacity: number; fee: number }
> = {
  'Single Sharing': { capacity: 1, fee: 12000 },
  'Double Sharing': { capacity: 2, fee: 9500 },
  'Triple Sharing': { capacity: 3, fee: 7800 },
  'Four Sharing': { capacity: 4, fee: 6500 },
};

const EMPTY_ROOM_FORM = {
  roomNumber: '',
  buildingBlock: 'Block A',
  floor: 1,
  roomType: 'Double Sharing' as Room['roomType'],
  totalCapacity: 2,
  monthlyFee: 9500,
  status: 'Available' as Room['status'],
};

export const RoomsPage: React.FC = () => {
  const { showToast } = useToast();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [blockFilter, setBlockFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);
  const [formState, setFormState] = useState(EMPTY_ROOM_FORM);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Room | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchRooms = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.get<Room[]>('/rooms');
      setRooms(data);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchRooms();
  }, [fetchRooms]);

  const blocks = useMemo(() => {
    return Array.from(new Set(rooms.map((r) => r.buildingBlock))).sort();
  }, [rooms]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rooms.filter((r) => {
      if (blockFilter !== 'ALL' && r.buildingBlock !== blockFilter) return false;
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.roomNumber.toLowerCase().includes(q) ||
        r.buildingBlock.toLowerCase().includes(q) ||
        r.roomType.toLowerCase().includes(q)
      );
    });
  }, [rooms, search, blockFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [search, blockFilter, statusFilter]);

  const openAdd = () => {
    setEditingRoom(null);
    setFormState(EMPTY_ROOM_FORM);
    setFormOpen(true);
  };

  const openEdit = (room: Room) => {
    setEditingRoom(room);
    setFormState({
      roomNumber: room.roomNumber,
      buildingBlock: room.buildingBlock,
      floor: room.floor,
      roomType: room.roomType,
      totalCapacity: room.totalCapacity,
      monthlyFee: room.monthlyFee,
      status: room.status,
    });
    setFormOpen(true);
  };

  const handleRoomTypeChange = (nextType: Room['roomType']) => {
    const preset = ROOM_TYPE_DEFAULTS[nextType];
    setFormState((prev) => ({
      ...prev,
      roomType: nextType,
      totalCapacity: preset.capacity,
      monthlyFee: editingRoom ? prev.monthlyFee : preset.fee,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingRoom) {
        await api.put(`/rooms/${editingRoom.id}`, formState);
        showToast(`Updated Room ${formState.roomNumber.toUpperCase()}`);
      } else {
        await api.post('/rooms', formState);
        showToast(`Added Room ${formState.roomNumber.toUpperCase()}`);
      }
      setFormOpen(false);
      await fetchRooms();
    } catch (err) {
      showToast(extractApiError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/rooms/${deleteTarget.id}`);
      showToast(`Deleted Room ${deleteTarget.roomNumber}`);
      setDeleteTarget(null);
      await fetchRooms();
    } catch (err) {
      showToast(extractApiError(err), 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Room Management"
        subtitle="Manage hostel room inventory, sharing types, monthly tariffs, and live bed availability."
        actions={
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Room
          </button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={fetchRooms} />}

      {/* Filter Bar */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by room number, block, or sharing type..."
            className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
          />
        </div>
        <select
          value={blockFilter}
          onChange={(e) => setBlockFilter(e.target.value)}
          className="px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
        >
          <option value="ALL">All Blocks</option>
          {blocks.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
        >
          <option value="ALL">All Statuses</option>
          <option value="Available">Available</option>
          <option value="Partially Occupied">Partially Occupied</option>
          <option value="Full">Full</option>
          <option value="Maintenance">Maintenance</option>
        </select>
      </div>

      {loading ? (
        <TableSkeleton rows={6} cols={8} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No rooms found"
          description="Adjust your filters or add a new hostel room to the inventory."
          action={
            <button
              type="button"
              onClick={openAdd}
              className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
            >
              Add Room
            </button>
          }
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Room No.</th>
                  <th className="py-3 px-4">Block &amp; Floor</th>
                  <th className="py-3 px-4">Room Type</th>
                  <th className="py-3 px-4">Bed Utilization</th>
                  <th className="py-3 px-4 text-right">Available</th>
                  <th className="py-3 px-4 text-right">Monthly Fee</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {paginated.map((room) => {
                  const pct =
                    room.totalCapacity > 0
                      ? Math.round((room.occupiedBeds / room.totalCapacity) * 100)
                      : 0;
                  return (
                    <tr key={room.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {room.roomNumber}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {room.buildingBlock} · Floor {room.floor}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                        {room.roomType}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <div className="w-20 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                pct >= 100 ? 'bg-rose-600' : 'bg-[#0F1D3A]'
                              }`}
                              style={{ width: `${Math.min(100, pct)}%` }}
                            />
                          </div>
                          <span className="font-mono text-xs text-slate-600 tabular-nums">
                            {room.occupiedBeds}/{room.totalCapacity}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs font-medium text-emerald-700 tabular-nums whitespace-nowrap">
                        {room.availableBeds}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-slate-800 tabular-nums whitespace-nowrap">
                        {formatINR(room.monthlyFee)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <StatusText status={room.status} />
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(room)}
                            title="Edit Room"
                            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(room)}
                            disabled={room.occupiedBeds > 0}
                            title={
                              room.occupiedBeds > 0
                                ? 'Cannot delete occupied room'
                                : 'Delete Room'
                            }
                            className="p-1.5 rounded-md text-slate-500 hover:text-rose-700 hover:bg-rose-50 disabled:opacity-35 disabled:cursor-not-allowed"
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

      {/* Add / Edit Room Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingRoom ? `Edit Room ${editingRoom.roomNumber}` : 'Add Hostel Room'}
        subtitle="Configure room capacity, sharing category, and monthly tariff."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Room Number</label>
              <input
                type="text"
                required
                placeholder="e.g. A-204"
                value={formState.roomNumber}
                onChange={(e) => setFormState({ ...formState, roomNumber: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Building / Block
              </label>
              <input
                type="text"
                required
                value={formState.buildingBlock}
                onChange={(e) => setFormState({ ...formState, buildingBlock: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Floor</label>
              <input
                type="number"
                min={0}
                max={20}
                required
                value={formState.floor}
                onChange={(e) => setFormState({ ...formState, floor: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Room Type</label>
              <select
                value={formState.roomType}
                onChange={(e) => handleRoomTypeChange(e.target.value as Room['roomType'])}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              >
                <option value="Single Sharing">Single Sharing</option>
                <option value="Double Sharing">Double Sharing</option>
                <option value="Triple Sharing">Triple Sharing</option>
                <option value="Four Sharing">Four Sharing</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Total Bed Capacity
              </label>
              <input
                type="number"
                min={1}
                max={8}
                required
                value={formState.totalCapacity}
                onChange={(e) =>
                  setFormState({ ...formState, totalCapacity: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Monthly Fee (INR)
              </label>
              <input
                type="number"
                min={500}
                step={100}
                required
                value={formState.monthlyFee}
                onChange={(e) => setFormState({ ...formState, monthlyFee: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Room Status</label>
              <select
                value={formState.status}
                onChange={(e) =>
                  setFormState({ ...formState, status: e.target.value as Room['status'] })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              >
                <option value="Available">Available / Active</option>
                <option value="Maintenance">Under Maintenance</option>
              </select>
            </div>
          </div>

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
              {saving ? 'Saving...' : editingRoom ? 'Save Changes' : 'Add Room'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Unoccupied Room"
        message={`Delete Room ${deleteTarget?.roomNumber} (${deleteTarget?.buildingBlock})? Rooms with active residents or historical allocations are protected automatically.`}
        confirmLabel="Delete Room"
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
};
