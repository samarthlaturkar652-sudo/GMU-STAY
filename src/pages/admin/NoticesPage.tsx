import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Pin, Trash2 } from 'lucide-react';
import { api, extractApiError } from '../../lib/api.ts';
import { Notice } from '../../types/hostel.ts';
import { useToast } from '../../context/ToastContext.tsx';
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Modal,
  PageHeader,
  TableSkeleton,
} from '../../components/ui/CommonUI.tsx';

export const NoticesPage: React.FC = () => {
  const { showToast } = useToast();
  const [notices, setNotices] = useState<Notice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [formState, setFormState] = useState({
    title: '',
    content: '',
    category: 'General' as Notice['category'],
    isPinned: false,
  });
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Notice | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadNotices = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.get<Notice[]>('/notices');
      setNotices(data);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNotices();
  }, [loadNotices]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/notices', formState);
      showToast('Hostel notice published to all residents');
      setModalOpen(false);
      setFormState({ title: '', content: '', category: 'General', isPinned: false });
      await loadNotices();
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
      await api.delete(`/notices/${deleteTarget.id}`);
      showToast('Notice removed');
      setDeleteTarget(null);
      await loadNotices();
    } catch (err) {
      showToast(extractApiError(err), 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Hostel Notices & Circulars"
        subtitle="Publish official announcements, mess updates, maintenance alerts, and fee reminders visible in the Student Portal."
        actions={
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Publish Notice
          </button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={loadNotices} />}

      {loading ? (
        <TableSkeleton rows={4} cols={3} />
      ) : notices.length === 0 ? (
        <EmptyState
          title="No hostel notices published"
          description="Post an announcement so students see important hostel updates immediately."
          action={
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
            >
              Publish Notice
            </button>
          }
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          {notices.map((n) => (
            <article key={n.id} className="p-6 flex items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  {n.isPinned && (
                    <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                      <Pin className="w-3.5 h-3.5" />
                      Pinned
                    </span>
                  )}
                  {n.isPinned && <span aria-hidden="true">·</span>}
                  <span className="font-medium text-slate-700">{n.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{n.postedBy}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {new Date(n.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <h2 className="mt-1.5 text-base font-semibold text-slate-900 font-display">
                  {n.title}
                </h2>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed whitespace-pre-wrap">
                  {n.content}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(n)}
                title="Delete Notice"
                className="p-2 rounded-md text-slate-400 hover:text-rose-700 hover:bg-rose-50 shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Publish Hostel Notice"
        subtitle="Notices appear immediately in the Student Resident Portal."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notice Title</label>
            <input
              type="text"
              required
              value={formState.title}
              onChange={(e) => setFormState({ ...formState, title: e.target.value })}
              placeholder="e.g. Semester Fee Deadline Extension"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
            <select
              value={formState.category}
              onChange={(e) =>
                setFormState({ ...formState, category: e.target.value as Notice['category'] })
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
            >
              <option value="General">General</option>
              <option value="Fee Reminder">Fee Reminder</option>
              <option value="Maintenance">Maintenance</option>
              <option value="Mess & Dining">Mess &amp; Dining</option>
              <option value="Security">Security</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Content</label>
            <textarea
              rows={4}
              required
              value={formState.content}
              onChange={(e) => setFormState({ ...formState, content: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={formState.isPinned}
              onChange={(e) => setFormState({ ...formState, isPinned: e.target.checked })}
              className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
            />
            Pin this notice to the top of the board
          </label>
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
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
            >
              {saving ? 'Publishing...' : 'Publish Notice'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Notice"
        message={`Remove "${deleteTarget?.title}" from the hostel notice board?`}
        confirmLabel="Delete Notice"
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
};
