'use client';

import { useRef, useState, type ChangeEvent } from 'react';
import { exportWorkspace, parseWorkspaceBackup, restoreWorkspace, saveWorkspace } from '@/lib/workspaceStorage';

const button = 'inline-flex min-h-11 items-center rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold';

export function WorkspaceBackup() {
  const [backup, setBackup] = useState<ReturnType<typeof parseWorkspaceBackup> | null>(null);
  const [message, setMessage] = useState('');
  const [restoring, setRestoring] = useState(false);
  const selection = useRef(0);

  function download() {
    try {
      const contents = exportWorkspace(localStorage);
      const url = URL.createObjectURL(new Blob([contents], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'promptbill-workspace.json';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage('Workspace backup downloaded.');
    } catch {
      setMessage('Unable to export. Check whether your saved workloads and watchlist can be read.');
    }
  }

  async function selectFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    const request = ++selection.current;
    event.target.value = '';
    setBackup(null);
    setMessage('');
    if (!file) return;
    try {
      const parsed = parseWorkspaceBackup(await file.text());
      if (request === selection.current) setBackup(parsed);
    } catch {
      if (request === selection.current) setMessage('Choose a valid PromptBill workspace backup. Saved data has been preserved.');
    }
  }

  async function restore() {
    if (!backup || restoring) return;
    setRestoring(true);
    try {
      await saveWorkspace(storage => restoreWorkspace(storage, backup));
      setBackup(null);
      setMessage('Workspace restored on this browser.');
    } catch {
      setMessage('Unable to restore the backup. Saved data has been preserved. You can retry.');
    } finally {
      setRestoring(false);
    }
  }

  return <section id="workspace-backup" className="scroll-mt-24 space-y-3 border-b border-slate-200 pb-5">
    <h2 className="text-xl font-semibold">Workspace backup</h2>
    <p className="max-w-2xl text-sm leading-6 text-slate-600">Download your workloads and watchlist to keep a copy or move them to another browser. The file includes application names. Keep it private.</p>
    <div className="flex flex-wrap items-start gap-3">
      <button type="button" className={button} onClick={download}>Download backup</button>
      <label className="grid min-w-0 gap-1 text-sm font-semibold">
        Choose a backup to restore
        <input type="file" className="max-w-full text-sm font-normal" accept=".json,application/json" disabled={restoring} onChange={selectFile} />
      </label>
    </div>
    {backup && <div className="space-y-2">
      <p>Replace this browser’s saved workspace with {backup.workloads.length} workloads and {backup.watches.length} watched models from the backup?</p>
      <div className="flex flex-wrap gap-3">
        <button type="button" className={button} disabled={restoring} onClick={restore}>Replace workspace</button>
        <button type="button" className={button} disabled={restoring} onClick={() => { setBackup(null); setMessage(''); }}>Cancel restore</button>
      </div>
    </div>}
    <p role="status" className="text-sm text-slate-600">{message}</p>
  </section>;
}
