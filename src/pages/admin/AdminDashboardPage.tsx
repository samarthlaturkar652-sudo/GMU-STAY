import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Plus, RefreshCw, ArrowRight } from 'lucide-react';
import { api, extractApiError } from '../../lib/api.ts';
import { AdminDashboardData } from '../../types/hostel.ts';
import {
  ErrorBanner,
  PageHeader,
  StatusText,
  TableSkeleton,
  formatINR,
} from '../../components/ui/CommonUI.tsx';

export const AdminDashboardPage: React.FC = () => {
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<AdminDashboardData>('/dashboard/admin');
      setData(res.data);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <PageHeader title="Admin Dashboard" subtitle="Loading live hostel operational metrics..." />
        <TableSkeleton rows={6} cols={4} />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="space-y-6">
        <PageHeader title="Admin Dashboard" />
        <ErrorBanner message={error} onRetry={loadDashboard} />
      </div>
    );
  }

  const k = data!.kpis;
  const occupancyPct =
    k.totalCapacity > 0 ? Math.round((k.occupiedBeds / k.totalCapacity) * 100) : 0;

  return (
    <div className="space-y-8">
      {/* GM University Campus Header Banner */}
      <section className="relative rounded-xl overflow-hidden border border-slate-200 bg-[#0F1D3A]">
        <img
          src="/assets/aistudio/image_dce531a7.png"
          alt="GM University Engineering Block"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B152B]/95 via-[#0F1D3A]/85 to-[#0F1D3A]/45" />

        <div className="relative z-10 px-6 py-6 sm:px-8 sm:py-7 flex flex-col md:flex-row md:items-center md:justify-between gap-5">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-14 h-14 rounded-lg overflow-hidden bg-[#5A181F] ring-1 ring-amber-300/50 shadow-md shrink-0">
              <img
                src="/assets/aistudio/image_7c0c318b.png"
                alt="GM University Emblem"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-amber-200/95">
                GM University · GMU Stay Hostel Administration
              </p>
              <h1 className="mt-0.5 text-2xl sm:text-3xl font-semibold tracking-tight text-white font-display">
                Admin Dashboard
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-slate-200">
                Live occupancy at{' '}
                <span className="font-mono font-semibold text-white tabular-nums">
                  {occupancyPct}%
                </span>{' '}
                across {k.totalRooms} rooms · {k.totalStudents} registered residents
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={loadDashboard}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-white/10 hover:bg-white/20 border border-white/20 rounded-lg transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <Link
              to="/allocations"
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Allocate Room
            </Link>
          </div>
        </div>
      </section>

      {error && <ErrorBanner message={error} onRetry={loadDashboard} />}

      {/* KPI Summary Strip - Flat Single Elevation Hairline Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">Total Students</p>
          <p className="mt-2 text-3xl font-semibold text-slate-900 font-mono tabular-nums">
            {k.totalStudents}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            {k.occupiedBeds} of {k.totalCapacity} beds assigned ({occupancyPct}%)
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">Rooms Overview</p>
          <p className="mt-2 text-3xl font-semibold text-slate-900 font-mono tabular-nums">
            {k.totalRooms}
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            <span className="text-slate-800 font-medium">{k.occupiedRooms}</span> occupied ·{' '}
            <span className="text-emerald-700 font-medium">{k.availableRooms}</span> with open beds
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">Hostel Fee Collected</p>
          <p className="mt-2 text-3xl font-semibold text-emerald-700 font-mono tabular-nums">
            {formatINR(k.totalFeeCollected)}
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            Pending dues:{' '}
            <span className="font-medium text-amber-700">{formatINR(k.pendingFees)}</span>
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">Active Complaints</p>
          <p className="mt-2 text-3xl font-semibold text-slate-900 font-mono tabular-nums">
            {k.activeComplaints}
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            Pending / In Progress · {k.visitorsToday} active visitor logs
          </p>
        </div>
      </section>

      {/* Charts Section */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Room Occupancy Chart */}
        <div className="bg-white border border-slate-200 rounded-lg p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900 font-display">
                Room Occupancy by Block
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Occupied beds compared against available capacity
              </p>
            </div>
            <Link
              to="/rooms"
              className="text-xs font-medium text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 whitespace-nowrap"
            >
              Manage rooms <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data!.occupancyByBlock}
                margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="block" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="occupied" name="Occupied Beds" fill="#0F1D3A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="available" name="Available Beds" fill="#16A34A" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Monthly Fee Collection Chart */}
        <div className="bg-white border border-slate-200 rounded-lg p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900 font-display">
                Monthly Fee Collection
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Collected vs pending hostel fees by billing month (INR)
              </p>
            </div>
            <Link
              to="/fees"
              className="text-xs font-medium text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 whitespace-nowrap"
            >
              View ledger <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data!.monthlyFeeCollection}
                margin={{ top: 8, right: 12, left: 6, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis
                  tick={{ fontSize: 12, fill: '#475569' }}
                  tickFormatter={(v) => `₹${Math.round(Number(v) / 1000)}k`}
                />
                <Tooltip
                  formatter={(value) => formatINR(Number(value))}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="collected" name="Collected" fill="#15803D" radius={[4, 4, 0, 0]} />
                <Bar dataKey="pending" name="Pending" fill="#D97706" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Bottom Tables: Recent Student Registrations & Recent Complaints */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <div>
              <h2 className="text-base font-semibold text-slate-900 font-display">
                Recent Student Registrations
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">Latest students admitted to hostel</p>
            </div>
            <Link
              to="/students"
              className="text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
            >
              All students
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Student</th>
                  <th className="py-3 px-4">USN</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4">Room</th>
                  <th className="py-3 px-5 text-right">Admission</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {data!.recentStudents.map((st) => (
                  <tr key={st.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-5 font-medium text-slate-900 whitespace-nowrap">
                      {st.fullName}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {st.usn}
                    </td>
                    <td className="py-3 px-4 text-slate-600 text-xs whitespace-nowrap">
                      {st.department} · Sem {st.semester}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs whitespace-nowrap">
                      {st.roomNumber ? (
                        <span className="text-slate-900 font-medium">{st.roomNumber}</span>
                      ) : (
                        <span className="text-amber-700">Unassigned</span>
                      )}
                    </td>
                    <td className="py-3 px-5 text-right font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {st.admissionDate}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <div>
              <h2 className="text-base font-semibold text-slate-900 font-display">
                Recent Complaints
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">Maintenance &amp; facility queue</p>
            </div>
            <Link
              to="/complaints"
              className="text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
            >
              Manage all
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {data!.recentComplaints.length === 0 ? (
              <p className="p-6 text-sm text-slate-500">No complaints recorded.</p>
            ) : (
              data!.recentComplaints.map((c) => (
                <div key={c.id} className="px-5 py-3.5 hover:bg-slate-50/70">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-medium text-slate-900 leading-snug">{c.title}</p>
                    <StatusText status={c.status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {c.category} · {c.studentName} ({c.roomNumber || 'Unassigned'})
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
