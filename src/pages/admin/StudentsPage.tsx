import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { Plus, Search, Eye, Pencil, Trash2, ArrowUpDown } from 'lucide-react';
import { api, extractApiError } from '../../lib/api.ts';
import { Student } from '../../types/hostel.ts';
import { useToast } from '../../context/ToastContext.tsx';
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Modal,
  PageHeader,
  PaginationBar,
  TableSkeleton,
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
    });
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingStudent) {
        await api.put(`/students/${editingStudent.id}`, formState);
        showToast(`Updated record for ${formState.fullName}`);
      } else {
        await api.post('/students', formState);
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
        subtitle="Register residents, search by USN or contact details, inspect student profiles, and track assigned rooms."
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
        <TableSkeleton rows={6} cols={7} />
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
                {paginated.map((st) => (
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
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {st.admissionDate}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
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

      {/* View Profile Modal */}
      <Modal
        open={Boolean(viewStudent)}
        onClose={() => setViewStudent(null)}
        title={viewStudent?.fullName || 'Student Profile'}
        subtitle={viewStudent ? `USN ${viewStudent.usn} · ${viewStudent.department}` : undefined}
      >
        {viewStudent && (
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-sm">
            <div>
              <dt className="text-xs text-slate-500">Email Address</dt>
              <dd className="mt-0.5 font-medium text-slate-900">{viewStudent.email}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Phone Number</dt>
              <dd className="mt-0.5 font-mono text-slate-900 tabular-nums">{viewStudent.phone}</dd>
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
