import React, { useEffect, useState, useCallback } from 'react';
import { Download } from 'lucide-react';
import { api, extractApiError } from '../../lib/api.ts';
import {
  AttendanceRecord,
  Complaint,
  FeePayment,
  Room,
  Student,
} from '../../types/hostel.ts';
import { useToast } from '../../context/ToastContext.tsx';
import {
  ErrorBanner,
  PageHeader,
  StatusText,
  TableSkeleton,
  downloadCsv,
  formatINR,
} from '../../components/ui/CommonUI.tsx';

type ReportTab =
  | 'students'
  | 'occupancy'
  | 'fees'
  | 'pending_fees'
  | 'complaints'
  | 'attendance';

const REPORT_TABS: { id: ReportTab; label: string }[] = [
  { id: 'students', label: 'Student Report' },
  { id: 'occupancy', label: 'Room Occupancy' },
  { id: 'fees', label: 'Fee Collection' },
  { id: 'pending_fees', label: 'Pending Payments' },
  { id: 'complaints', label: 'Complaints' },
  { id: 'attendance', label: 'Attendance' },
];

export const ReportsPage: React.FC = () => {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<ReportTab>('students');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [students, setStudents] = useState<Student[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [fees, setFees] = useState<FeePayment[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);

  const loadAllReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sRes, rRes, fRes, cRes, aRes] = await Promise.all([
        api.get<Student[]>('/students'),
        api.get<Room[]>('/rooms'),
        api.get<FeePayment[]>('/fees'),
        api.get<Complaint[]>('/complaints'),
        api.get<AttendanceRecord[]>('/attendance'),
      ]);
      setStudents(sRes.data);
      setRooms(rRes.data);
      setFees(fRes.data);
      setComplaints(cRes.data);
      setAttendance(aRes.data);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAllReports();
  }, [loadAllReports]);

  const pendingPayments = fees.filter((f) => f.status !== 'Paid');

  const handleExportCurrent = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    if (activeTab === 'students') {
      downloadCsv(
        `student-report-${stamp}.csv`,
        [
          'ID',
          'Full Name',
          'USN',
          'Email',
          'Phone',
          'Department',
          'Semester',
          'Room',
          'Total Fee',
          'Amount Paid',
          'Balance Due',
          'Admission Date',
        ],
        students.map((s) => [
          s.id,
          s.fullName,
          s.usn,
          s.email,
          s.phone,
          s.department,
          s.semester,
          s.roomNumber || 'Unassigned',
          s.totalFeeBilled ?? 0,
          s.totalFeePaid ?? 0,
          s.feeBalance ?? 0,
          s.admissionDate,
        ])
      );
    } else if (activeTab === 'occupancy') {
      downloadCsv(
        `room-occupancy-report-${stamp}.csv`,
        ['Room No', 'Block', 'Floor', 'Type', 'Capacity', 'Occupied', 'Available', 'Monthly Fee', 'Status'],
        rooms.map((r) => [
          r.roomNumber,
          r.buildingBlock,
          r.floor,
          r.roomType,
          r.totalCapacity,
          r.occupiedBeds,
          r.availableBeds,
          r.monthlyFee,
          r.status,
        ])
      );
    } else if (activeTab === 'fees') {
      downloadCsv(
        `fee-collection-report-${stamp}.csv`,
        ['Ref', 'Student', 'USN', 'Month', 'Total Fee', 'Amount Paid', 'Balance Due', 'Method', 'Date', 'Status'],
        fees.map((f) => [
          f.transactionRef,
          f.studentName,
          f.studentUsn,
          f.billingMonth,
          f.amount,
          f.paidAmount,
          f.balanceAmount,
          f.paymentMethod,
          f.paymentDate,
          f.status,
        ])
      );
    } else if (activeTab === 'pending_fees') {
      downloadCsv(
        `pending-payments-report-${stamp}.csv`,
        ['Ref', 'Student', 'USN', 'Room', 'Month', 'Total Fee', 'Amount Paid', 'Balance Due', 'Status'],
        pendingPayments.map((f) => [
          f.transactionRef,
          f.studentName,
          f.studentUsn,
          f.roomNumber || 'Unassigned',
          f.billingMonth,
          f.amount,
          f.paidAmount,
          f.balanceAmount,
          f.status,
        ])
      );
    } else if (activeTab === 'complaints') {
      downloadCsv(
        `complaints-report-${stamp}.csv`,
        ['ID', 'Category', 'Title', 'Student', 'Room', 'Priority', 'Assigned To', 'Status', 'Resolution Notes'],
        complaints.map((c) => [
          c.id,
          c.category,
          c.title,
          c.studentName,
          c.roomNumber || 'Unassigned',
          c.priority,
          c.assignedTo || 'Unassigned',
          c.status,
          c.resolutionNotes || '',
        ])
      );
    } else {
      downloadCsv(
        `attendance-report-${stamp}.csv`,
        ['Date', 'Student', 'USN', 'Room', 'Entry Time', 'Exit Time', 'Status', 'Remarks'],
        attendance.map((a) => [
          a.date,
          a.studentName,
          a.studentUsn,
          a.roomNumber || 'Unassigned',
          a.entryTime || '',
          a.exitTime || '',
          a.status,
          a.remarks || '',
        ])
      );
    }
    showToast('CSV report downloaded');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & CSV Exports"
        subtitle="Generate structured administrative reports across all hostel modules and download directly to CSV."
        actions={
          <button
            type="button"
            onClick={handleExportCurrent}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Export Current Report (CSV)
          </button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={loadAllReports} />}

      {/* Interactive Report Selector Bar */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
        {REPORT_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === tab.id
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <TableSkeleton rows={6} cols={6} />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            {activeTab === 'students' && (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4">USN</th>
                    <th className="py-3 px-4">Student Name</th>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4">Room</th>
                    <th className="py-3 px-4 text-right">Total Fee</th>
                    <th className="py-3 px-4 text-right">Paid</th>
                    <th className="py-3 px-4 text-right">Balance Due</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {students.map((s) => (
                    <tr key={s.id}>
                      <td className="py-3 px-4 font-mono text-xs">{s.usn}</td>
                      <td className="py-3 px-4 font-medium text-slate-900">{s.fullName}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {s.department} · Sem {s.semester}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs">
                        {s.roomNumber || 'Unassigned'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                        {formatINR(s.totalFeeBilled ?? 0)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                        {formatINR(s.totalFeePaid ?? 0)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-amber-700 tabular-nums">
                        {formatINR(s.feeBalance ?? 0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {activeTab === 'occupancy' && (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4">Room</th>
                    <th className="py-3 px-4">Block / Floor</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4 text-right">Capacity</th>
                    <th className="py-3 px-4 text-right">Occupied</th>
                    <th className="py-3 px-4 text-right">Available</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {rooms.map((r) => (
                    <tr key={r.id}>
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                        {r.roomNumber}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {r.buildingBlock} · Floor {r.floor}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700">{r.roomType}</td>
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                        {r.totalCapacity}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                        {r.occupiedBeds}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs font-medium text-emerald-700 tabular-nums">
                        {r.availableBeds}
                      </td>
                      <td className="py-3 px-4">
                        <StatusText status={r.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {(activeTab === 'fees' || activeTab === 'pending_fees') && (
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
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {(activeTab === 'fees' ? fees : pendingPayments).map((f) => (
                    <tr key={f.id}>
                      <td className="py-3 px-4 font-mono text-xs">{f.transactionRef}</td>
                      <td className="py-3 px-4">
                        <span className="font-medium text-slate-900">{f.studentName}</span>{' '}
                        <span className="font-mono text-xs text-slate-500">({f.studentUsn})</span>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs">{f.billingMonth}</td>
                      <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums">
                        {formatINR(f.amount)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                        {formatINR(f.paidAmount)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-amber-700 tabular-nums">
                        {formatINR(f.balanceAmount)}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {f.paymentMethod} · <span className="font-mono">{f.paymentDate}</span>
                      </td>
                      <td className="py-3 px-4">
                        <StatusText status={f.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {activeTab === 'complaints' && (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4">ID</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Title</th>
                    <th className="py-3 px-4">Student / Room</th>
                    <th className="py-3 px-4">Assigned Staff</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {complaints.map((c) => (
                    <tr key={c.id}>
                      <td className="py-3 px-4 font-mono text-xs">#{c.id}</td>
                      <td className="py-3 px-4 text-xs text-slate-700">{c.category}</td>
                      <td className="py-3 px-4 font-medium text-slate-900">{c.title}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {c.studentName} ({c.roomNumber || 'Unassigned'})
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {c.assignedTo || 'Unassigned'}
                      </td>
                      <td className="py-3 px-4">
                        <StatusText status={c.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {activeTab === 'attendance' && (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Student</th>
                    <th className="py-3 px-4">Room</th>
                    <th className="py-3 px-4">Entry</th>
                    <th className="py-3 px-4">Exit</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {attendance.map((a) => (
                    <tr key={a.id}>
                      <td className="py-3 px-4 font-mono text-xs">{a.date}</td>
                      <td className="py-3 px-4 font-medium text-slate-900">
                        {a.studentName}{' '}
                        <span className="font-mono text-xs text-slate-500">({a.studentUsn})</span>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs">{a.roomNumber || '—'}</td>
                      <td className="py-3 px-4 font-mono text-xs">{a.entryTime || '—'}</td>
                      <td className="py-3 px-4 font-mono text-xs">{a.exitTime || '—'}</td>
                      <td className="py-3 px-4">
                        <StatusText status={a.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
