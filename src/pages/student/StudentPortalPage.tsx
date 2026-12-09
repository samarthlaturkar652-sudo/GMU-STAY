import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Receipt, Pin, Printer } from 'lucide-react';
import { api, extractApiError } from '../../lib/api.ts';
import { ComplaintCategory, FeePayment, StudentPortalData } from '../../types/hostel.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import {
  EmptyState,
  ErrorBanner,
  Modal,
  PageHeader,
  StatusText,
  TableSkeleton,
  formatINR,
} from '../../components/ui/CommonUI.tsx';

type PortalTab = 'overview' | 'fees' | 'complaints' | 'notices' | 'attendance';

const CATEGORIES: ComplaintCategory[] = [
  'Electricity',
  'Water supply',
  'Cleaning',
  'Internet',
  'Room maintenance',
  'Food',
  'Other',
];

export const StudentPortalPage: React.FC = () => {
  const { profile } = useAuth();
  const { showToast } = useToast();
  const isAdmin = profile?.role === 'ADMIN';

  const [data, setData] = useState<StudentPortalData | null>(null);
  const [selectedPreviewId, setSelectedPreviewId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<PortalTab>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [complaintOpen, setComplaintOpen] = useState(false);
  const [complaintForm, setComplaintForm] = useState({
    category: 'Internet' as ComplaintCategory,
    title: '',
    description: '',
    priority: 'Medium' as 'Low' | 'Medium' | 'High',
  });
  const [submittingComplaint, setSubmittingComplaint] = useState(false);
  const [receiptTarget, setReceiptTarget] = useState<FeePayment | null>(null);

  const loadPortal = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const query = isAdmin && selectedPreviewId ? `?previewStudentId=${selectedPreviewId}` : '';
      const res = await api.get<StudentPortalData>(`/student-portal/me${query}`);
      setData(res.data);
      if (isAdmin && !selectedPreviewId && res.data.student) {
        setSelectedPreviewId(String(res.data.student.id));
      }
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [isAdmin, selectedPreviewId]);

  useEffect(() => {
    void loadPortal();
  }, [loadPortal]);

  const handleSubmitComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data?.student) return;
    setSubmittingComplaint(true);
    try {
      await api.post('/complaints', {
        ...complaintForm,
        ...(isAdmin ? { studentId: data.student.id } : {}),
      });
      showToast('Complaint submitted to the hostel maintenance desk');
      setComplaintOpen(false);
      setComplaintForm({ category: 'Internet', title: '', description: '', priority: 'Medium' });
      await loadPortal();
    } catch (err) {
      showToast(extractApiError(err), 'error');
    } finally {
      setSubmittingComplaint(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <PageHeader title="Student Resident Portal" subtitle="Loading your hostel profile..." />
        <TableSkeleton rows={5} cols={4} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="relative rounded-xl overflow-hidden border border-slate-200 bg-[#0F1D3A]">
        <img
          src="/assets/aistudio/image_dce531a7.png"
          alt="GM University Campus"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B152B]/95 via-[#0F1D3A]/85 to-[#0F1D3A]/45" />
        <div className="relative z-10 px-6 py-6 sm:px-8 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-12 h-12 rounded-lg overflow-hidden bg-[#5A181F] ring-1 ring-amber-300/50 shrink-0">
              <img
                src="/assets/aistudio/image_7c0c318b.png"
                alt="GM University Logo"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-amber-200/95">
                GM University · GMU Stay Student Portal
              </p>
              <h1 className="mt-0.5 text-2xl font-semibold text-white font-display tracking-tight">
                {data?.student ? data.student.fullName : 'Student Resident Portal'}
              </h1>
              <p className="mt-0.5 text-xs text-slate-200">
                {data?.student
                  ? `USN ${data.student.usn} · ${data.student.department} · Semester ${data.student.semester}`
                  : 'View your hostel profile, allocated room, fee history, notices, and attendance.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {isAdmin && data?.availablePreviewStudents && data.availablePreviewStudents.length > 0 && (
              <select
                value={selectedPreviewId}
                onChange={(e) => setSelectedPreviewId(e.target.value)}
                aria-label="Preview resident account"
                className="px-3 py-2 text-xs bg-white text-slate-900 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
              >
                {data.availablePreviewStudents.map((st) => (
                  <option key={st.id} value={st.id}>
                    Previewing: {st.fullName} ({st.usn})
                  </option>
                ))}
              </select>
            )}
            {data?.student && (
              <button
                type="button"
                onClick={() => setComplaintOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Submit Complaint
              </button>
            )}
          </div>
        </div>
      </section>

      {error && <ErrorBanner message={error} onRetry={loadPortal} />}

      {!data?.student ? (
        <div className="space-y-6">
          <EmptyState
            title="No hostel student profile linked to your email"
            description={`Your account (${profile?.email}) is signed in as a student, but no hostel admission record matches this email yet. Please ask the Hostel Administrator to register your email in Student Management.`}
          />
          {data && data.notices.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
              <h2 className="text-base font-semibold text-slate-900 font-display">
                Public Hostel Notices
              </h2>
              <div className="divide-y divide-slate-100">
                {data.notices.map((n) => (
                  <div key={n.id} className="py-3">
                    <p className="text-sm font-medium text-slate-900">{n.title}</p>
                    <p className="text-xs text-slate-600 mt-1">{n.content}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Student Summary Strip */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <p className="text-xs text-slate-500">Allocated Room</p>
              <p className="mt-1.5 text-2xl font-semibold font-mono text-slate-900">
                {data.room ? data.room.roomNumber : 'Pending'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {data.room
                  ? `${data.room.buildingBlock} · Floor ${data.room.floor} · ${data.room.roomType}`
                  : 'Awaiting warden allocation'}
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <p className="text-xs text-slate-500">Total Fees Paid</p>
              <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-emerald-700">
                {formatINR(data.feeSummary.totalPaid)}
              </p>
              <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                Monthly tariff: {formatINR(data.feeSummary.monthlyFee)}
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <p className="text-xs text-slate-500">Pending Fee Balance</p>
              <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-amber-700">
                {formatINR(data.feeSummary.pendingAmount)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {data.feeSummary.pendingAmount === 0 ? 'All dues cleared' : 'Due for current cycle'}
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <p className="text-xs text-slate-500">Open Complaints</p>
              <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
                {data.complaints.filter((c) => c.status !== 'Resolved').length}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {data.complaints.length} total ticket(s) submitted
              </p>
            </div>
          </section>

          {/* Portal Section Tabs */}
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
            {(
              [
                { id: 'overview', label: 'Profile & Room' },
                { id: 'fees', label: 'Fee History' },
                { id: 'complaints', label: 'My Complaints' },
                { id: 'notices', label: 'Hostel Notices' },
                { id: 'attendance', label: 'Attendance History' },
              ] as { id: PortalTab; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Tab Content */}
          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white border border-slate-200 rounded-lg p-6">
                <h2 className="text-base font-semibold text-slate-900 font-display pb-3 border-b border-slate-100">
                  Student Profile Details
                </h2>
                <dl className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div>
                    <dt className="text-xs text-slate-500">Full Name</dt>
                    <dd className="mt-0.5 font-medium text-slate-900">{data.student.fullName}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">USN / Registration</dt>
                    <dd className="mt-0.5 font-mono text-slate-900">{data.student.usn}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Email</dt>
                    <dd className="mt-0.5 text-slate-800">{data.student.email}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Phone</dt>
                    <dd className="mt-0.5 font-mono text-slate-800">{data.student.phone}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Department &amp; Semester</dt>
                    <dd className="mt-0.5 text-slate-800">
                      {data.student.department} · Sem {data.student.semester}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Admission Date</dt>
                    <dd className="mt-0.5 font-mono text-slate-800">{data.student.admissionDate}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-slate-500">Parent / Guardian</dt>
                    <dd className="mt-0.5 text-slate-800">
                      {data.student.guardianName} · {data.student.guardianPhone}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-slate-500">Permanent Address</dt>
                    <dd className="mt-0.5 text-slate-800">{data.student.address}</dd>
                  </div>
                </dl>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-6">
                <h2 className="text-base font-semibold text-slate-900 font-display pb-3 border-b border-slate-100">
                  Allocated Room Specification
                </h2>
                {data.room ? (
                  <dl className="mt-4 grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <dt className="text-xs text-slate-500">Room Number</dt>
                      <dd className="mt-0.5 font-mono text-lg font-semibold text-slate-900">
                        {data.room.roomNumber}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Room Status</dt>
                      <dd className="mt-1">
                        <StatusText status={data.room.status} />
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Building / Block</dt>
                      <dd className="mt-0.5 text-slate-800">{data.room.buildingBlock}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Floor</dt>
                      <dd className="mt-0.5 font-mono text-slate-800">Floor {data.room.floor}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Sharing Category</dt>
                      <dd className="mt-0.5 text-slate-800">{data.room.roomType}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Occupancy</dt>
                      <dd className="mt-0.5 font-mono text-slate-800 tabular-nums">
                        {data.room.occupiedBeds} / {data.room.totalCapacity} beds occupied
                      </dd>
                    </div>
                    <div className="col-span-2 pt-3 border-t border-slate-100">
                      <dt className="text-xs text-slate-500">Monthly Hostel Tariff</dt>
                      <dd className="mt-0.5 font-mono text-xl font-semibold text-emerald-700 tabular-nums">
                        {formatINR(data.room.monthlyFee)} / month
                      </dd>
                    </div>
                  </dl>
                ) : (
                  <p className="mt-4 text-sm text-slate-500">
                    No room has been assigned yet. Contact the Chief Warden office for bed
                    allocation.
                  </p>
                )}
              </div>
            </div>
          )}

          {activeTab === 'fees' && (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              {data.payments.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  No fee payment records found for your account yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                        <th className="py-3 px-4">Reference</th>
                        <th className="py-3 px-4">Month</th>
                        <th className="py-3 px-4 text-right">Amount</th>
                        <th className="py-3 px-4">Method</th>
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Receipt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {data.payments.map((p) => (
                        <tr key={p.id}>
                          <td className="py-3 px-4 font-mono text-xs">{p.transactionRef}</td>
                          <td className="py-3 px-4 font-mono text-xs">{p.billingMonth}</td>
                          <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums">
                            {formatINR(p.amount)}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">{p.paymentMethod}</td>
                          <td className="py-3 px-4 font-mono text-xs text-slate-500">
                            {p.paymentDate}
                          </td>
                          <td className="py-3 px-4">
                            <StatusText status={p.status} />
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => setReceiptTarget(p)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-md"
                            >
                              <Receipt className="w-3.5 h-3.5" />
                              View
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === 'complaints' && (
            <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
              {data.complaints.length === 0 ? (
                <div className="p-8 text-center">
                  <p className="text-sm text-slate-600">You have not submitted any complaints.</p>
                  <button
                    type="button"
                    onClick={() => setComplaintOpen(true)}
                    className="mt-3 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
                  >
                    Submit First Complaint
                  </button>
                </div>
              ) : (
                data.complaints.map((c) => (
                  <div key={c.id} className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono">#{c.id}</span>
                        <span>·</span>
                        <span className="font-medium text-slate-700">{c.category}</span>
                        <span>·</span>
                        <span>Priority: {c.priority}</span>
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900">{c.title}</h3>
                      <p className="text-xs text-slate-600 leading-relaxed">{c.description}</p>
                      {c.assignedTo && (
                        <p className="text-xs text-slate-500 pt-1">
                          Assigned to: <span className="font-medium text-slate-700">{c.assignedTo}</span>
                        </p>
                      )}
                      {c.resolutionNotes && (
                        <p className="text-xs text-emerald-700 pt-0.5">
                          Resolution notes: {c.resolutionNotes}
                        </p>
                      )}
                    </div>
                    <div className="shrink-0">
                      <StatusText status={c.status} />
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'notices' && (
            <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
              {data.notices.map((n) => (
                <article key={n.id} className="p-5">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    {n.isPinned && (
                      <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                        <Pin className="w-3.5 h-3.5" /> Pinned
                      </span>
                    )}
                    {n.isPinned && <span>·</span>}
                    <span className="font-medium text-slate-700">{n.category}</span>
                    <span>·</span>
                    <span>{n.postedBy}</span>
                    <span>·</span>
                    <span className="font-mono">
                      {new Date(n.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-sm font-semibold text-slate-900 font-display">
                    {n.title}
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{n.content}</p>
                </article>
              ))}
            </div>
          )}

          {activeTab === 'attendance' && (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              {data.attendance.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  No attendance entries recorded yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">Entry Time</th>
                        <th className="py-3 px-4">Exit Time</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">Remarks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {data.attendance.map((a) => (
                        <tr key={a.id}>
                          <td className="py-3 px-4 font-mono text-xs">{a.date}</td>
                          <td className="py-3 px-4 font-mono text-xs">{a.entryTime || '—'}</td>
                          <td className="py-3 px-4 font-mono text-xs">{a.exitTime || '—'}</td>
                          <td className="py-3 px-4">
                            <StatusText status={a.status} />
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">{a.remarks || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Submit Complaint Modal */}
      <Modal
        open={complaintOpen}
        onClose={() => setComplaintOpen(false)}
        title="Submit Maintenance Complaint"
        subtitle="Your room number is linked automatically so maintenance staff can locate the issue."
      >
        <form onSubmit={handleSubmitComplaint} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <select
                value={complaintForm.category}
                onChange={(e) =>
                  setComplaintForm({
                    ...complaintForm,
                    category: e.target.value as ComplaintCategory,
                  })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Priority</label>
              <select
                value={complaintForm.priority}
                onChange={(e) =>
                  setComplaintForm({
                    ...complaintForm,
                    priority: e.target.value as 'Low' | 'Medium' | 'High',
                  })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Issue Title</label>
            <input
              type="text"
              required
              value={complaintForm.title}
              onChange={(e) => setComplaintForm({ ...complaintForm, title: e.target.value })}
              placeholder="e.g. Study lamp socket not working"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Details</label>
            <textarea
              rows={3}
              required
              value={complaintForm.description}
              onChange={(e) =>
                setComplaintForm({ ...complaintForm, description: e.target.value })
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
            />
          </div>
          <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setComplaintOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingComplaint}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
            >
              {submittingComplaint ? 'Submitting...' : 'Submit Complaint'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Receipt Modal */}
      <Modal
        open={Boolean(receiptTarget)}
        onClose={() => setReceiptTarget(null)}
        title="GM University · Hostel Fee Receipt"
        subtitle={receiptTarget ? `GMU Stay · Ref ${receiptTarget.transactionRef}` : undefined}
      >
        {receiptTarget && (
          <div className="space-y-4 text-sm">
            <div className="flex items-center gap-3 pb-3 border-b border-slate-200">
              <div className="w-10 h-10 rounded-lg overflow-hidden bg-[#5A181F] border border-amber-700/30 shrink-0">
                <img
                  src="/assets/aistudio/image_7c0c318b.png"
                  alt="GM University Emblem"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900 font-display">GM University</p>
                <p className="text-xs text-slate-500">GMU Stay Hostel Accounts Receipt</p>
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-4">
              <div>
                <dt className="text-xs text-slate-500">Resident</dt>
                <dd className="font-medium text-slate-900">{receiptTarget.studentName}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">USN</dt>
                <dd className="font-mono text-slate-900">{receiptTarget.studentUsn}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Billing Cycle</dt>
                <dd className="font-mono text-slate-900">{receiptTarget.billingMonth}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Payment Date</dt>
                <dd className="font-mono text-slate-900">{receiptTarget.paymentDate}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Method</dt>
                <dd className="text-slate-900">{receiptTarget.paymentMethod}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Status</dt>
                <dd>
                  <StatusText status={receiptTarget.status} />
                </dd>
              </div>
            </dl>
            <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
              <span className="text-slate-600 font-medium">Amount</span>
              <span className="font-mono text-xl font-semibold text-emerald-700 tabular-nums">
                {formatINR(receiptTarget.amount)}
              </span>
            </div>
            <div className="pt-3 flex justify-end no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0F1D3A] rounded-lg"
              >
                <Printer className="w-4 h-4" /> Print Receipt
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
