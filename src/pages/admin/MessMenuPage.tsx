import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Clock, Pencil, Plus, Star, Trash2, UtensilsCrossed } from 'lucide-react';
import { api, extractApiError } from '../../lib/api.ts';
import { DayOfWeek, MealRatingRecord, MealType, MessMenuMeal } from '../../types/hostel.ts';
import { useToast } from '../../context/ToastContext.tsx';
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Modal,
  PageHeader,
  TableSkeleton,
} from '../../components/ui/CommonUI.tsx';

const DAYS: DayOfWeek[] = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

const MEAL_TYPES: MealType[] = ['Breakfast', 'Lunch', 'Evening Snacks', 'Dinner'];

const DEFAULT_TIMINGS: Record<MealType, { start: string; end: string }> = {
  Breakfast: { start: '07:30 AM', end: '09:30 AM' },
  Lunch: { start: '12:30 PM', end: '02:30 PM' },
  'Evening Snacks': { start: '04:30 PM', end: '05:45 PM' },
  Dinner: { start: '07:30 PM', end: '09:30 PM' },
};

function getTodayWeekday(): DayOfWeek {
  const idx = new Date().getDay(); // 0 = Sunday
  const map: DayOfWeek[] = [
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ];
  return map[idx] || 'Monday';
}

export const MessMenuPage: React.FC = () => {
  const { showToast } = useToast();
  const [meals, setMeals] = useState<MessMenuMeal[]>([]);
  const [ratings, setRatings] = useState<MealRatingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<'menu' | 'ratings'>('menu');
  const [selectedDay, setSelectedDay] = useState<DayOfWeek | 'ALL'>(getTodayWeekday());

  const [modalOpen, setModalOpen] = useState(false);
  const [editingMeal, setEditingMeal] = useState<MessMenuMeal | null>(null);
  const [form, setForm] = useState({
    dayOfWeek: getTodayWeekday() as DayOfWeek,
    mealType: 'Breakfast' as MealType,
    items: '',
    servingStart: '07:30 AM',
    servingEnd: '09:30 AM',
    dietaryNote: 'Veg',
    specialNote: '',
  });
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<MessMenuMeal | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [menuRes, ratingsRes] = await Promise.all([
        api.get<MessMenuMeal[]>('/mess-menu'),
        api.get<MealRatingRecord[]>('/mess-menu/ratings'),
      ]);
      setMeals(menuRes.data);
      setRatings(ratingsRes.data);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredMeals = useMemo(() => {
    if (selectedDay === 'ALL') return meals;
    return meals.filter((m) => m.dayOfWeek === selectedDay);
  }, [meals, selectedDay]);

  const overallRating = useMemo(() => {
    if (ratings.length === 0) return 0;
    const sum = ratings.reduce((acc, r) => acc + r.rating, 0);
    return Math.round((sum / ratings.length) * 10) / 10;
  }, [ratings]);

  const openCreate = () => {
    setEditingMeal(null);
    const defaultDay = selectedDay === 'ALL' ? getTodayWeekday() : selectedDay;
    setForm({
      dayOfWeek: defaultDay,
      mealType: 'Breakfast',
      items: '',
      servingStart: DEFAULT_TIMINGS.Breakfast.start,
      servingEnd: DEFAULT_TIMINGS.Breakfast.end,
      dietaryNote: 'Veg',
      specialNote: '',
    });
    setModalOpen(true);
  };

  const openEdit = (meal: MessMenuMeal) => {
    setEditingMeal(meal);
    setForm({
      dayOfWeek: meal.dayOfWeek,
      mealType: meal.mealType,
      items: meal.items,
      servingStart: meal.servingStart,
      servingEnd: meal.servingEnd,
      dietaryNote: meal.dietaryNote || '',
      specialNote: meal.specialNote || '',
    });
    setModalOpen(true);
  };

  const handleMealTypeChange = (nextType: MealType) => {
    const preset = DEFAULT_TIMINGS[nextType];
    setForm((prev) => ({
      ...prev,
      mealType: nextType,
      servingStart: editingMeal ? prev.servingStart : preset.start,
      servingEnd: editingMeal ? prev.servingEnd : preset.end,
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        dietaryNote: form.dietaryNote.trim() || null,
        specialNote: form.specialNote.trim() || null,
      };
      if (editingMeal) {
        await api.put(`/mess-menu/${editingMeal.id}`, payload);
        showToast(`Updated ${form.dayOfWeek} ${form.mealType} menu`);
      } else {
        await api.post('/mess-menu', payload);
        showToast(`Added ${form.dayOfWeek} ${form.mealType} to mess schedule`);
      }
      setModalOpen(false);
      await loadData();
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
      await api.delete(`/mess-menu/${deleteTarget.id}`);
      showToast(`Removed ${deleteTarget.dayOfWeek} ${deleteTarget.mealType}`);
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      showToast(extractApiError(err), 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mess Menu & Food Ratings"
        subtitle="Manage daily meal schedules, dining hall serving timings, and monitor resident food ratings."
        actions={
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Meal Slot
          </button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={loadData} />}

      {/* KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs text-slate-500">Weekly Meal Slots</p>
          <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {meals.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">Across 7 dining days</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs text-slate-500">Average Food Rating</p>
          <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-emerald-700">
            {overallRating > 0 ? `${overallRating.toFixed(1)} / 5.0` : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500">From resident dining feedback</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs text-slate-500">Total Ratings Logged</p>
          <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {ratings.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">Verified student submissions</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs text-slate-500">Today&apos;s Dining Day</p>
          <p className="mt-1.5 text-2xl font-semibold font-display text-slate-900">
            {getTodayWeekday()}
          </p>
          <p className="mt-1 text-xs text-slate-500">4 scheduled meal sessions</p>
        </div>
      </section>

      {/* Primary View Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setViewMode('menu')}
            className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              viewMode === 'menu'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Daily Meal Schedule
          </button>
          <button
            type="button"
            onClick={() => setViewMode('ratings')}
            className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              viewMode === 'ratings'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Resident Ratings ({ratings.length})
          </button>
        </div>

        {viewMode === 'menu' && (
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            <button
              type="button"
              onClick={() => setSelectedDay('ALL')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                selectedDay === 'ALL'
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
                onClick={() => setSelectedDay(day)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  selectedDay === day
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {day.slice(0, 3)}
              </button>
            ))}
          </div>
        )}
      </div>

      {loading ? (
        <TableSkeleton rows={5} cols={5} />
      ) : viewMode === 'menu' ? (
        filteredMeals.length === 0 ? (
          <EmptyState
            title="No meals scheduled for this day"
            description="Add Breakfast, Lunch, Evening Snacks, or Dinner slots with serving timings."
            action={
              <button
                type="button"
                onClick={openCreate}
                className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
              >
                Add First Meal Slot
              </button>
            }
          />
        ) : (
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4">Day &amp; Meal</th>
                    <th className="py-3 px-4">Serving Timing</th>
                    <th className="py-3 px-4">Menu Items</th>
                    <th className="py-3 px-4">Resident Rating</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredMeals.map((meal) => (
                    <tr key={meal.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-medium text-slate-900">{meal.mealType}</div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {meal.dayOfWeek}
                          {meal.dietaryNote ? ` · ${meal.dietaryNote}` : ''}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          {meal.servingStart} – {meal.servingEnd}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 max-w-md">
                        <p className="text-sm text-slate-800 leading-relaxed">{meal.items}</p>
                        {meal.specialNote && (
                          <p className="text-xs text-emerald-700 mt-0.5">{meal.specialNote}</p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {meal.ratingCount > 0 ? (
                          <div className="inline-flex items-center gap-1.5 text-xs font-mono tabular-nums">
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                            <span className="font-semibold text-slate-900">
                              {meal.averageRating.toFixed(1)}
                            </span>
                            <span className="text-slate-500">({meal.ratingCount})</span>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">No ratings yet</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEdit(meal)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 bg-white hover:bg-slate-50 rounded-md"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(meal)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-rose-700 border border-rose-200 bg-white hover:bg-rose-50 rounded-md"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : ratings.length === 0 ? (
        <EmptyState
          title="No student meal ratings yet"
          description="When residents rate daily meals from the Student Portal, their star scores and feedback will appear here."
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Resident / Room</th>
                  <th className="py-3 px-4">Meal</th>
                  <th className="py-3 px-4">Rating</th>
                  <th className="py-3 px-4">Feedback</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {ratings.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {r.ratingDate}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-xs">
                      <div className="font-medium text-slate-900">{r.studentName}</div>
                      <div className="font-mono text-slate-500">
                        {r.studentUsn} · {r.roomNumber || 'Unassigned'}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div className="font-medium text-slate-900">
                        {r.dayOfWeek} · {r.mealType}
                      </div>
                      <div className="text-slate-500 truncate max-w-xs">{r.items}</div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                        {r.rating} / 5
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 max-w-md">
                      {r.feedback || <span className="text-slate-400">No comment provided</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Meal Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingMeal ? 'Edit Mess Menu Slot' : 'Add Mess Menu Slot'}
        subtitle="Set the daily dish list and exact dining hall serving window."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Day of Week</label>
              <select
                value={form.dayOfWeek}
                onChange={(e) => setForm({ ...form, dayOfWeek: e.target.value as DayOfWeek })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              >
                {DAYS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Meal Session</label>
              <select
                value={form.mealType}
                onChange={(e) => handleMealTypeChange(e.target.value as MealType)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              >
                {MEAL_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Serving Start Time
              </label>
              <input
                type="text"
                required
                value={form.servingStart}
                onChange={(e) => setForm({ ...form, servingStart: e.target.value })}
                placeholder="e.g. 07:30 AM"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Serving End Time
              </label>
              <input
                type="text"
                required
                value={form.servingEnd}
                onChange={(e) => setForm({ ...form, servingEnd: e.target.value })}
                placeholder="e.g. 09:30 AM"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Menu Dishes / Items
            </label>
            <textarea
              rows={3}
              required
              value={form.items}
              onChange={(e) => setForm({ ...form, items: e.target.value })}
              placeholder="e.g. Masala Dosa, Sambar, Coconut Chutney, Boiled Egg / Banana, Coffee & Tea"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Dietary Info (Optional)
              </label>
              <input
                type="text"
                value={form.dietaryNote}
                onChange={(e) => setForm({ ...form, dietaryNote: e.target.value })}
                placeholder="e.g. Veg · High Protein"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Special Note (Optional)
              </label>
              <input
                type="text"
                value={form.specialNote}
                onChange={(e) => setForm({ ...form, specialNote: e.target.value })}
                placeholder="e.g. Sunday Special Dessert"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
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
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
            >
              <UtensilsCrossed className="w-4 h-4" />
              {saving ? 'Saving...' : editingMeal ? 'Save Changes' : 'Save Meal Slot'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Mess Menu Slot"
        message={`Remove ${deleteTarget?.dayOfWeek} ${deleteTarget?.mealType} from the weekly mess schedule? Associated ratings for this slot will also be removed.`}
        confirmLabel="Delete Meal"
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
};
