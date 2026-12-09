import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { dismissActivityIssue, getActivityState, subscribeActivity } from '../lib/activityStore';

const SHOW_AFTER_MS = 600; // quick operations never flash the pill

// Mounted once in main.jsx. A small corner pill that says what the app is doing, never blocks the
// screen (it ignores taps except its own close button), and turns amber only for real problems.
export default function ActivityIndicator() {
  const { active, issue } = useSyncExternalStore(subscribeActivity, getActivityState);
  const [shown, setShown] = useState(false);
  const busy = active.length > 0;

  useEffect(() => {
    if (!busy) { setShown(false); return undefined; }
    const timer = setTimeout(() => setShown(true), SHOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, [busy]);

  const label = busy ? `${active[active.length - 1].label}…${active.length > 1 ? ` (${active.length})` : ''}` : '';
  return (
    <div className="fixed bottom-3 left-3 z-[80] flex flex-col items-start gap-2 pointer-events-none" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
      {issue && (
        <div role="alert" className="pointer-events-auto max-w-xs flex items-start gap-2 rounded-2xl border border-amber-300 bg-amber-50/95 px-3 py-2 text-xs text-amber-900 shadow-lg backdrop-blur">
          <span className="break-words">{issue.message}</span>
          <button type="button" aria-label="Dismiss" onClick={dismissActivityIssue} className="font-black leading-none px-1">×</button>
        </div>
      )}
      {busy && shown && (
        <div role="status" aria-live="polite" className="flex items-center gap-2 rounded-full border border-stone-200 bg-white/90 px-3 py-1.5 text-xs font-bold text-stone-500 shadow-sm backdrop-blur">
          <svg className="h-3 w-3 motion-safe:animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" opacity="0.25" /><path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>
          <span>{label}</span>
        </div>
      )}
    </div>
  );
}
