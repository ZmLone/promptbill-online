'use client';

import React, { useState } from 'react';
import type { AdminSiteUpdate } from '@/lib/adminModelSchema';

interface AdminSiteUpdatesEditorProps {
  updates: AdminSiteUpdate[];
  onChange: (next: AdminSiteUpdate[]) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const INPUT_CLASS =
  'min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900';

function emptyDraft(): AdminSiteUpdate {
  // Deterministic placeholder timestamps: this runs as initial useState on
  // both server and client, so Date.now() here would produce different
  // values per side (#418). Real timestamps/IDs are minted on save/reset
  // (client-only interactions), never during the initial render.
  const now = '1970-01-01T00:00:00.000Z';
  return {
    id: 'update-draft',
    title: '',
    message: '',
    badgeLabel: 'Update',
    linkText: '',
    linkUrl: '',
    displayStyle: 'top-bar',
    active: false,
    createdAt: now,
    updatedAt: now,
  };
}

export function AdminSiteUpdatesEditor({ updates, onChange, onNotify }: AdminSiteUpdatesEditorProps) {
  const [draft, setDraft] = useState<AdminSiteUpdate>(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);

  const activeCount = updates.filter((u) => u.active).length;

  function resetDraft() {
    setDraft(emptyDraft());
    setEditingId(null);
  }

  function handleSave() {
    if (!draft.title.trim() && !draft.message.trim()) {
      onNotify('error', 'Add a title or message before saving this update.');
      return;
    }
    // Mint the real ID/timestamps at save time (client-only interaction).
    const now = new Date().toISOString();
    const isPlaceholderDraft = draft.id === 'update-draft' || draft.createdAt === '1970-01-01T00:00:00.000Z';
    const record: AdminSiteUpdate = {
      ...draft,
      id: isPlaceholderDraft ? `update-${Date.now()}` : draft.id,
      title: draft.title.trim(),
      message: draft.message.trim(),
      badgeLabel: draft.badgeLabel.trim() || 'Update',
      linkText: draft.linkText.trim(),
      linkUrl: draft.linkUrl.trim(),
      updatedAt: now,
      createdAt: isPlaceholderDraft ? now : draft.createdAt || now,
    };
    if (editingId) {
      onChange(updates.map((u) => (u.id === editingId ? record : u)));
      onNotify('success', 'Site update saved. Publish to make it live.');
    } else {
      onChange([record, ...updates]);
      onNotify('success', 'Site update created. Publish to make it live.');
    }
    resetDraft();
  }

  function handleEdit(update: AdminSiteUpdate) {
    setDraft({ ...update });
    setEditingId(update.id);
  }

  function handleDelete(id: string) {
    onChange(updates.filter((u) => u.id !== id));
    if (editingId === id) resetDraft();
    onNotify('success', 'Site update deleted. Publish to apply.');
  }

  function handleToggle(update: AdminSiteUpdate) {
    const now = new Date().toISOString();
    onChange(
      updates.map((u) => (u.id === update.id ? { ...u, active: !u.active, updatedAt: now } : u))
    );
  }

  return (
    <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">Site Updates</h3>
          <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-slate-600">
            Optional site-wide announcements shown on the public site. Activate an update and
            publish to show it; with 0 active updates, nothing is rendered. Visitors can dismiss
            each announcement, and dismissals are remembered on their device.
          </p>
        </div>
        <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-900">
          {activeCount} active
        </span>
      </div>

      <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div className="text-sm font-bold text-slate-900">
          {editingId ? 'Edit update' : 'New update'}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-semibold text-slate-700">
            <span>Title</span>
            <input
              type="text"
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              placeholder="e.g. Batch pricing is live"
              className={INPUT_CLASS}
            />
          </label>
          <label className="space-y-1 text-xs font-semibold text-slate-700">
            <span>Badge Label</span>
            <input
              type="text"
              value={draft.badgeLabel}
              onChange={(e) => setDraft({ ...draft, badgeLabel: e.target.value })}
              placeholder="New Feature"
              className={INPUT_CLASS}
            />
          </label>
          <label className="space-y-1 text-xs font-semibold text-slate-700 sm:col-span-2">
            <span>Message</span>
            <input
              type="text"
              value={draft.message}
              onChange={(e) => setDraft({ ...draft, message: e.target.value })}
              placeholder="Short announcement shown to visitors"
              className={INPUT_CLASS}
            />
          </label>
          <label className="space-y-1 text-xs font-semibold text-slate-700">
            <span>Link Text (optional)</span>
            <input
              type="text"
              value={draft.linkText}
              onChange={(e) => setDraft({ ...draft, linkText: e.target.value })}
              placeholder="Learn more"
              className={INPUT_CLASS}
            />
          </label>
          <label className="space-y-1 text-xs font-semibold text-slate-700">
            <span>Link URL (optional)</span>
            <input
              type="text"
              value={draft.linkUrl}
              onChange={(e) => setDraft({ ...draft, linkUrl: e.target.value })}
              placeholder="/models or https://…"
              className={INPUT_CLASS}
            />
          </label>
          <label className="space-y-1 text-xs font-semibold text-slate-700">
            <span>Display Style</span>
            <select
              value={draft.displayStyle}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  displayStyle: e.target.value === 'sticky-note' ? 'sticky-note' : 'top-bar',
                })
              }
              className={INPUT_CLASS}
            >
              <option value="top-bar">Top Announcement Bar</option>
              <option value="sticky-note">Dismissible Sticky Note</option>
            </select>
          </label>
          <label className="inline-flex items-end gap-2 pb-2 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={draft.active}
              onChange={(e) => setDraft({ ...draft, active: e.target.checked })}
              className="h-4 w-4"
            />
            <span>Active</span>
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleSave}
            className="min-h-[38px] rounded-lg bg-emerald-800 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-900"
          >
            {editingId ? 'Save Changes' : 'Create Update'}
          </button>
          {editingId ? (
            <button
              type="button"
              onClick={resetDraft}
              className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel Edit
            </button>
          ) : null}
        </div>
      </div>


      {updates.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
          No site updates yet. Create one above — it stays hidden until you mark it Active and
          publish.
        </p>
      ) : (
        <ul className="space-y-2">
          {updates.map((update) => (
            <li
              key={update.id}
              className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3"
            >
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  update.active
                    ? 'bg-emerald-100 text-emerald-900'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {update.active ? 'Active' : 'Inactive'}
              </span>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                {update.badgeLabel}
              </span>
              <span className="min-w-0 flex-1 text-sm text-slate-800">
                <strong className="font-semibold">{update.title}</strong>
                {update.title && update.message ? ' — ' : ''}
                <span className="text-slate-600">{update.message}</span>
              </span>
              <span className="text-[11px] font-medium text-slate-500">
                {update.displayStyle === 'sticky-note' ? 'Sticky Note' : 'Top Bar'}
              </span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => handleToggle(update)}
                  className="min-h-[32px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-50"
                >
                  {update.active ? 'Deactivate' : 'Activate'}
                </button>
                <button
                  type="button"
                  onClick={() => handleEdit(update)}
                  className="min-h-[32px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-50"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(update.id)}
                  className="min-h-[32px] rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-800 hover:bg-rose-100"
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

