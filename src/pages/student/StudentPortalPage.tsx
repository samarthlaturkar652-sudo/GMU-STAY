import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Clock,
  PackageSearch,
  Pin,
  Plus,
  Printer,
  Receipt,
  ShoppingBag,
  Star,
} from 'lucide-react';
import { api, extractApiError } from '../../lib/api.ts';
import {
  ComplaintCategory,
  DayOfWeek,
  FeePayment,
  FoodDeliveryPlatform,
  LostItemCategory,
  MessMenuMeal,
  StudentPortalData,
} from '../../types/hostel.ts';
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

type PortalTab =
  | 'overview'
  | 'mess'
  | 'food-delivery'
  | 'lost-items'
  | 'fees'
  | 'complaints'
  | 'notices'
  | 'attendance';

const DAYS: DayOfWeek[] = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

const CATEGORIES: ComplaintCategory[] = [
  'Electricity',
  'Water supply',
  'Cleaning',
  'Internet',
  'Room maintenance',
  'Food',
  'Other',
];

const LOST_CATEGORIES: LostItemCategory[] = [
  'Electronics',
  'ID / Documents',
  'Keys & Wallet',
  'Books & Stationery',
  'Clothing & Accessories',
  'Cash / Valuables',
  'Other',
];

const FOOD_PLATFORMS: FoodDeliveryPlatform[] = [
  'Swiggy',
  'Zomato',
  'Dominos',
  'Blinkit / Instamart',
  'Local Restaurant',
  'Other',
];

function getTodayWeekday(): DayOfWeek {
  const map: DayOfWeek[] = [
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ];
  return map[new Date().getDay()] || 'Monday';
}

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

  // Mess menu & rating state
  const [selectedMenuDay, setSelectedMenuDay] = useState<DayOfWeek | 'ALL'>(getTodayWeekday());
  const [ratingMeal, setRatingMeal] = useState<MessMenuMeal | null>(null);
  const [ratingStars, setRatingStars] = useState<number>(5);
  const [ratingFeedback, setRatingFeedback] = useState<string>('');
  const [submittingRating, setSubmittingRating] = useState(false);

  // Lost item state
  const [lostModalOpen, setLostModalOpen] = useState(false);
  const [lostForm, setLostForm] = useState({
    itemName: '',
    category: 'Electronics' as LostItemCategory,
    description: '',
    lastSeenLocation: '',
    lostDate: new Date().toISOString().slice(0, 10),
  });
  const [submittingLost, setSubmittingLost] = useState(false);

  // Food delivery state
  const [deliveryModalOpen, setDeliveryModalOpen] = useState(false);
  const [deliveryForm, setDeliveryForm] = useState({
    platform: 'Swiggy' as FoodDeliveryPlatform,
    restaurantName: '',
    orderReference: '',
    itemsSummary: '',
    expectedTime: '08:30 PM',
    deliveryPersonContact: '',
    paymentMode: 'Prepaid' as 'Prepaid' | 'Cash on Delivery',
    deliveryInstructions: '',
  });
  const [submittingDelivery, setSubmittingDelivery] = useState(false);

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

  const filteredMessMenu = useMemo(() => {
    if (!data?.messMenu) return [];
    if (selectedMenuDay === 'ALL') return data.messMenu;
    return data.messMenu.filter((m) => m.dayOfWeek === selectedMenuDay);
  }, [data?.messMenu, selectedMenuDay]);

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

  const openRateMealModal = (meal: MessMenuMeal) => {
    setRatingMeal(meal);
    setRatingStars(meal.myRating?.rating ?? 5);
    setRatingFeedback(meal.myRating?.feedback ?? '');
  };

  const handleSubmitRating = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ratingMeal || !data?.student) return;
    setSubmittingRating(true);
    try {
      await api.post('/mess-menu/ratings', {
        mealId: ratingMeal.id,
        rating: ratingStars,
        feedback: ratingFeedback.trim() || null,
        ratingDate: new Date().toISOString().slice(0, 10),
        ...(isAdmin ? { studentId: data.student.id } : {}),
      });
      showToast(`Thank you! Rated ${ratingMeal.mealType} ${ratingStars}/5`);
      setRatingMeal(null);
      await loadPortal();
    } catch (err) {
      showToast(extractApiError(err), 'error');
    } finally {
      setSubmittingRating(false);
    }
  };

  const handleSubmitLostItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data?.student) return;
    setSubmittingLost(true);
    try {
      await api.post('/lost-items', {
        ...lostForm,
        ...(isAdmin ? { studentId: data.student.id } : {}),
      });
      showToast('Lost item reported to Warden & Security Lost & Found Desk');
      setLostModalOpen(false);
      setLostForm({
        itemName: '',
        category: 'Electronics',
        description: '',
        lastSeenLocation: data.room ? `Room ${data.room.roomNumber}` : '',
        lostDate: new Date().toISOString().slice(0, 10),
      });
      await loadPortal();
    } catch (err) {
      showToast(extractApiError(err), 'error');
    } finally {
      setSubmittingLost(false);
    }
  };

  const handleSubmitFoodDelivery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data?.student) return;
    setSubmittingDelivery(true);
    try {
      await api.post('/food-deliveries', {
        ...deliveryForm,
        deliveryPersonContact: deliveryForm.deliveryPersonContact.trim() || null,
        deliveryInstructions: deliveryForm.deliveryInstructions.trim() || null,
        ...(isAdmin ? { studentId: data.student.id } : {}),
      });
      showToast('Food order info sent to Main Gate Security for room delivery');
      setDeliveryModalOpen(false);
      setDeliveryForm({
        platform: 'Swiggy',
        restaurantName: '',
        orderReference: '',
        itemsSummary: '',
        expectedTime: '08:30 PM',
        deliveryPersonContact: '',
        paymentMode: 'Prepaid',
        deliveryInstructions: '',
      });
      await loadPortal();
    } catch (err) {
      showToast(extractApiError(err), 'error');
    } finally {
      setSubmittingDelivery(false);
    }
  };

  const handleCancelDelivery = async (deliveryId: number) => {
    if (!data?.student) return;
    try {
      await api.patch(`/food-deliveries/${deliveryId}/cancel`, {
        ...(isAdmin ? { studentId: data.student.id } : {}),
      });
      showToast('Food delivery notice cancelled');
      await loadPortal();
    } catch (err) {
      showToast(extractApiError(err), 'error');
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
                of {formatINR(data.feeSummary.totalBilled)} billed · Tariff{' '}
                {formatINR(data.feeSummary.monthlyFee)}/mo
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <p className="text-xs text-slate-500">Pending Fee Balance</p>
              <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-amber-700">
                {formatINR(data.feeSummary.pendingAmount)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {data.feeSummary.pendingAmount === 0 ? 'All dues cleared' : 'Remaining balance due'}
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
                { id: 'mess', label: 'Mess Menu & Ratings' },
                { id: 'food-delivery', label: 'Food Delivery' },
                { id: 'lost-items', label: 'Lost Items' },
                { id: 'fees', label: 'Fee History' },
                { id: 'complaints', label: 'My Complaints' },
                { id: 'notices', label: 'Hostel Notices' },
                { id: 'attendance', label: 'Attendance' },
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

          {activeTab === 'mess' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 font-display">
                    Daily Mess Menu &amp; Serving Timings
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Check meal dishes, dining hall hours, and share your food quality rating.
                  </p>
                </div>
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
                  <button
                    type="button"
                    onClick={() => setSelectedMenuDay('ALL')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      selectedMenuDay === 'ALL'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Full Week
                  </button>
                  {DAYS.map((day) => (
                    <button
                      key={day}
                      type="button"
                      onClick={() => setSelectedMenuDay(day)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        selectedMenuDay === day
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {day.slice(0, 3)}
                    </button>
                  ))}
                </div>
              </div>

              {filteredMessMenu.length === 0 ? (
                <EmptyState
                  title="No meals published for this day"
                  description="The mess office has not published menu items for the selected day yet."
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredMessMenu.map((meal) => (
                    <div
                      key={meal.id}
                      className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                          <span className="font-medium text-slate-700">
                            {meal.dayOfWeek}
                            {meal.dietaryNote ? ` · ${meal.dietaryNote}` : ''}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-600">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            {meal.servingStart} – {meal.servingEnd}
                          </span>
                        </div>
                        <h3 className="mt-1.5 text-base font-semibold text-slate-900 font-display">
                          {meal.mealType}
                        </h3>
                        <p className="mt-1.5 text-sm text-slate-700 leading-relaxed">
                          {meal.items}
                        </p>
                        {meal.specialNote && (
                          <p className="mt-1 text-xs font-medium text-emerald-700">
                            {meal.specialNote}
                          </p>
                        )}
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                        <div className="text-xs text-slate-600">
                          {meal.ratingCount > 0 ? (
                            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                              <strong className="text-slate-900">
                                {meal.averageRating.toFixed(1)}
                              </strong>
                              <span className="text-slate-500">
                                ({meal.ratingCount} {meal.ratingCount === 1 ? 'rating' : 'ratings'})
                              </span>
                            </span>
                          ) : (
                            <span className="text-slate-400">No ratings yet</span>
                          )}
                          {meal.myRating && (
                            <span className="ml-2 text-emerald-700 font-medium">
                              · Your rating: {meal.myRating.rating}/5
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => openRateMealModal(meal)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
                        >
                          <Star className="w-3.5 h-3.5 text-amber-500" />
                          {meal.myRating ? 'Update Rating' : 'Rate Food'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'food-delivery' && (
            <div className="space-y-4">
              <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 font-display">
                    Security Gate Food Delivery to Room
                  </h2>
                  <p className="text-xs text-slate-600 mt-1 max-w-2xl">
                    Ordered food from Swiggy, Zomato, or a restaurant? Submit your order details
                    here so hostel security can verify your parcel at the main gate and deliver it
                    straight to{' '}
                    <span className="font-mono font-semibold text-slate-900">
                      {data.room ? `Room ${data.room.roomNumber}` : 'your room'}
                    </span>
                    .
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDeliveryModalOpen(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap shrink-0"
                >
                  <ShoppingBag className="w-4 h-4" />
                  Notify Security of Food Order
                </button>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
                {data.foodDeliveries.length === 0 ? (
                  <div className="p-8 text-center">
                    <p className="text-sm text-slate-600">
                      You have not submitted any outside food delivery notices yet.
                    </p>
                    <button
                      type="button"
                      onClick={() => setDeliveryModalOpen(true)}
                      className="mt-3 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
                    >
                      Register Food Order
                    </button>
                  </div>
                ) : (
                  data.foodDeliveries.map((order) => (
                    <div
                      key={order.id}
                      className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-medium text-slate-800">{order.platform}</span>
                          <span>·</span>
                          <span className="font-mono">Ref {order.orderReference}</span>
                          <span>·</span>
                          <span className="font-mono">ETA {order.expectedTime}</span>
                          <span>·</span>
                          <span>{order.paymentMode}</span>
                        </div>
                        <h3 className="text-sm font-semibold text-slate-900">
                          {order.restaurantName} — {order.itemsSummary}
                        </h3>
                        {order.deliveryInstructions && (
                          <p className="text-xs text-slate-600">
                            Instructions: {order.deliveryInstructions}
                          </p>
                        )}
                        <div className="text-xs text-slate-500 pt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                          {order.securityGuardName && (
                            <span>
                              Security Handler:{' '}
                              <strong className="text-slate-800">{order.securityGuardName}</strong>
                            </span>
                          )}
                          {order.gateReceivedAt && (
                            <span className="font-mono">Gate Received: {order.gateReceivedAt}</span>
                          )}
                          {order.deliveredAt && (
                            <span className="font-mono text-emerald-700 font-medium">
                              Delivered to Room: {order.deliveredAt}
                            </span>
                          )}
                        </div>
                        {order.securityNotes && (
                          <p className="text-xs text-emerald-700 pt-0.5">
                            Security note: {order.securityNotes}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <StatusText status={order.status} />
                        {order.status === 'Ordered' && (
                          <button
                            type="button"
                            onClick={() => handleCancelDelivery(order.id)}
                            className="px-2.5 py-1 text-xs font-medium text-rose-700 border border-rose-200 hover:bg-rose-50 rounded-md whitespace-nowrap"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {activeTab === 'lost-items' && (
            <div className="space-y-4">
              <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 font-display">
                    Room &amp; Hostel Lost Items
                  </h2>
                  <p className="text-xs text-slate-600 mt-1">
                    Lost something from your room or hostel premises? Report it immediately so
                    wardens and security can assist with recovery.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setLostForm((prev) => ({
                      ...prev,
                      lastSeenLocation:
                        prev.lastSeenLocation || (data.room ? `Room ${data.room.roomNumber}` : ''),
                    }));
                    setLostModalOpen(true);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap shrink-0"
                >
                  <PackageSearch className="w-4 h-4" />
                  Report Lost Item
                </button>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
                {data.lostItems.length === 0 ? (
                  <div className="p-8 text-center">
                    <p className="text-sm text-slate-600">
                      You have no lost item reports on file.
                    </p>
                  </div>
                ) : (
                  data.lostItems.map((item) => (
                    <div
                      key={item.id}
                      className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono">#{item.id}</span>
                          <span>·</span>
                          <span className="font-medium text-slate-700">{item.category}</span>
                          <span>·</span>
                          <span className="font-mono">Lost {item.lostDate}</span>
                          <span>·</span>
                          <span>Last seen: {item.lastSeenLocation}</span>
                        </div>
                        <h3 className="text-sm font-semibold text-slate-900">{item.itemName}</h3>
                        <p className="text-xs text-slate-600 leading-relaxed">{item.description}</p>
                        {item.foundLocation && (
                          <p className="text-xs text-emerald-700 font-medium pt-1">
                            Found Location / Pickup: {item.foundLocation}
                          </p>
                        )}
                        {item.wardenRemarks && (
                          <p className="text-xs text-slate-600 pt-0.5">
                            Warden / Security Update: {item.wardenRemarks}
                          </p>
                        )}
                      </div>
                      <div className="shrink-0">
                        <StatusText status={item.status} />
                      </div>
                    </div>
                  ))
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
                        <th className="py-3 px-4 text-right">Total Fee</th>
                        <th className="py-3 px-4 text-right">Amount Paid</th>
                        <th className="py-3 px-4 text-right">Balance Due</th>
                        <th className="py-3 px-4">Method &amp; Date</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Receipt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {data.payments.map((p) => (
                        <tr key={p.id}>
                          <td className="py-3 px-4 font-mono text-xs">{p.transactionRef}</td>
                          <td className="py-3 px-4 font-mono text-xs">{p.billingMonth}</td>
                          <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                            {formatINR(p.amount)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                            {formatINR(p.paidAmount)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums">
                            <span
                              className={
                                p.balanceAmount > 0 ? 'text-amber-700' : 'text-slate-400'
                              }
                            >
                              {formatINR(p.balanceAmount)}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            <div>{p.paymentMethod}</div>
                            <div className="font-mono text-[11px] text-slate-400">
                              {p.paymentDate}
                            </div>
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
                <span className="text-slate-700 font-medium">Balance Remaining</span>
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    receiptTarget.balanceAmount > 0 ? 'text-amber-700' : 'text-slate-500'
                  }`}
                >
                  {formatINR(receiptTarget.balanceAmount)}
                </span>
              </div>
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
      {/* Rate Meal Modal */}
      <Modal
        open={Boolean(ratingMeal)}
        onClose={() => setRatingMeal(null)}
        title={`Rate ${ratingMeal?.mealType ?? 'Meal'}`}
        subtitle={
          ratingMeal
            ? `${ratingMeal.dayOfWeek} · ${ratingMeal.servingStart} – ${ratingMeal.servingEnd}`
            : undefined
        }
        maxWidthClass="max-w-md"
      >
        {ratingMeal && (
          <form onSubmit={handleSubmitRating} className="space-y-4">
            <p className="text-xs text-slate-600 leading-relaxed">{ratingMeal.items}</p>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-2">
                Select Star Rating
              </label>
              <div className="flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRatingStars(star)}
                    className={`p-2 rounded-lg border transition-colors ${
                      star <= ratingStars
                        ? 'border-amber-300 bg-amber-50 text-amber-500'
                        : 'border-slate-200 bg-white text-slate-300 hover:text-amber-400'
                    }`}
                    aria-label={`Rate ${star} out of 5 stars`}
                  >
                    <Star
                      className={`w-6 h-6 ${star <= ratingStars ? 'fill-amber-400 text-amber-500' : ''}`}
                    />
                  </button>
                ))}
                <span className="ml-2 text-sm font-mono font-semibold text-slate-800">
                  {ratingStars} / 5
                </span>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Feedback / Suggestions (Optional)
              </label>
              <textarea
                rows={3}
                value={ratingFeedback}
                onChange={(e) => setRatingFeedback(e.target.value)}
                placeholder="Share taste, freshness, hygiene, or portion feedback for the mess team..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setRatingMeal(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingRating}
                className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
              >
                {submittingRating ? 'Submitting...' : 'Submit Rating'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Report Lost Item Modal */}
      <Modal
        open={lostModalOpen}
        onClose={() => setLostModalOpen(false)}
        title="Report Lost Item from Room"
        subtitle="Your room number is linked automatically so hostel staff and security can assist."
      >
        <form onSubmit={handleSubmitLostItem} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Item Name</label>
              <input
                type="text"
                required
                value={lostForm.itemName}
                onChange={(e) => setLostForm({ ...lostForm, itemName: e.target.value })}
                placeholder="e.g. Wrist Watch, Earbuds, ID Card"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <select
                value={lostForm.category}
                onChange={(e) =>
                  setLostForm({ ...lostForm, category: e.target.value as LostItemCategory })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              >
                {LOST_CATEGORIES.map((c) => (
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
                value={lostForm.lastSeenLocation}
                onChange={(e) => setLostForm({ ...lostForm, lastSeenLocation: e.target.value })}
                placeholder="e.g. Room A-101 Desk / Laundry Area"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Date Lost</label>
              <input
                type="date"
                required
                value={lostForm.lostDate}
                onChange={(e) => setLostForm({ ...lostForm, lostDate: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Description &amp; Identifying Details
            </label>
            <textarea
              rows={3}
              required
              value={lostForm.description}
              onChange={(e) => setLostForm({ ...lostForm, description: e.target.value })}
              placeholder="Describe color, brand, unique marks, or approximate time noticed missing..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
            />
          </div>
          <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setLostModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingLost}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
            >
              {submittingLost ? 'Reporting...' : 'Submit Lost Item Report'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Notify Security of Food Order Modal */}
      <Modal
        open={deliveryModalOpen}
        onClose={() => setDeliveryModalOpen(false)}
        title="Notify Security of Food Order"
        subtitle={
          data?.room
            ? `Security will receive this order at the gate and deliver it to Room ${data.room.roomNumber} (${data.room.buildingBlock}).`
            : 'Provide your order details so hostel security can verify and deliver it to your room.'
        }
      >
        <form onSubmit={handleSubmitFoodDelivery} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Order Platform
              </label>
              <select
                value={deliveryForm.platform}
                onChange={(e) =>
                  setDeliveryForm({
                    ...deliveryForm,
                    platform: e.target.value as FoodDeliveryPlatform,
                  })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              >
                {FOOD_PLATFORMS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Restaurant / Store
              </label>
              <input
                type="text"
                required
                value={deliveryForm.restaurantName}
                onChange={(e) =>
                  setDeliveryForm({ ...deliveryForm, restaurantName: e.target.value })
                }
                placeholder="e.g. Meghana Foods, Domino's"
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
                value={deliveryForm.orderReference}
                onChange={(e) =>
                  setDeliveryForm({ ...deliveryForm, orderReference: e.target.value })
                }
                placeholder="e.g. 4821"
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
                value={deliveryForm.expectedTime}
                onChange={(e) =>
                  setDeliveryForm({ ...deliveryForm, expectedTime: e.target.value })
                }
                placeholder="e.g. 08:30 PM"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Payment Mode</label>
              <select
                value={deliveryForm.paymentMode}
                onChange={(e) =>
                  setDeliveryForm({
                    ...deliveryForm,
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
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Food Items Summary
            </label>
            <input
              type="text"
              required
              value={deliveryForm.itemsSummary}
              onChange={(e) => setDeliveryForm({ ...deliveryForm, itemsSummary: e.target.value })}
              placeholder="e.g. 1 Veg Pulao, 1 Paneer Roll"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Delivery Partner Name / Phone (Optional)
              </label>
              <input
                type="text"
                value={deliveryForm.deliveryPersonContact}
                onChange={(e) =>
                  setDeliveryForm({ ...deliveryForm, deliveryPersonContact: e.target.value })
                }
                placeholder="Optional contact for gate check"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Security Instructions (Optional)
              </label>
              <input
                type="text"
                value={deliveryForm.deliveryInstructions}
                onChange={(e) =>
                  setDeliveryForm({ ...deliveryForm, deliveryInstructions: e.target.value })
                }
                placeholder="e.g. Please knock softly or leave at door"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setDeliveryModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingDelivery}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
            >
              {submittingDelivery ? 'Sending to Security...' : 'Send Order Info to Security'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
