import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { PUSH_PROBLEM_STATUSES, PUSH_RESULT_LABELS, getAirtablePushState, setAirtablePushState, subscribeAirtablePush } from '../lib/airtablePushStore';

// Mounted once in main.jsx (outside App) so the push keeps showing - and finishing - while the user
// moves between screens. The work itself runs in the browser, so the tab must stay open until it's done.
export default function AirtablePushToast() {
  const push = useSyncExternalStore(subscribeAirtablePush, getAirtablePushState);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const stage = push?.stage;

  useEffect(() => {
    if (stage !== 'pushing') return undefined;
    const warn = event => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [stage]);
  useEffect(() => { if (stage !== 'result') setDetailsOpen(false); }, [stage]);

  if (stage === 'pushing') {
    const text = push.phase === 'uploading'
      ? `Sending to AirTable… ${push.done || 0} of ${push.total} coffees done`
      : 'Preparing PDFs…';
    return (
      <div className="fixed bottom-4 right-4 z-[90] max-w-xs rounded-2xl bg-white p-4 shadow-2xl border border-stone-200 text-sm text-stone-700" role="status">
        <p className="font-black text-stone-900">Push to AirTable</p>
        <p>{text}</p>
        <p className="text-xs text-stone-500 mt-1">You can keep working. Keep this tab open until it finishes.</p>
      </div>
    );
  }
  if (stage !== 'result') return null;

  const results = push.results || [];
  const problems = Boolean(push.failure) || results.some(r => PUSH_PROBLEM_STATUSES.includes(r.status));
  const summary = push.failure ? `Push failed: ${push.failure}`
    : push.none ? 'No samples have a Sample ID filled in — nothing to push.'
    : `${results.filter(r => !PUSH_PROBLEM_STATUSES.includes(r.status)).length} of ${results.length} coffees done${problems ? ` · ${results.filter(r => PUSH_PROBLEM_STATUSES.includes(r.status)).length} need attention` : ''}`;

  if (!detailsOpen) {
    return (
      <div className={`fixed bottom-4 right-4 z-[90] max-w-xs rounded-2xl bg-white p-4 shadow-2xl border text-sm ${problems ? 'border-red-300 text-red-700' : 'border-stone-200 text-stone-700'}`} role={problems ? 'alert' : 'status'}>
        <p className="font-black text-stone-900">Push to AirTable</p>
        <p className="break-words">{summary}</p>
        <div className="flex gap-3 mt-2">
          {!push.failure && !push.none && <button type="button" className="text-xs font-bold underline" onClick={() => setDetailsOpen(true)}>Details</button>}
          <button type="button" className="text-xs font-bold underline" onClick={() => setAirtablePushState(null)}>Dismiss</button>
        </div>
      </div>
    );
  }
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-stone-900/60 backdrop-blur-sm p-6" onClick={() => setDetailsOpen(false)}>
      <div className="bg-white w-full max-w-sm rounded-[2rem] p-8 space-y-4 shadow-2xl" onClick={event => event.stopPropagation()}>
        <h3 className="text-xl font-black text-stone-900">Push to AirTable</h3>
        <ul className="text-sm text-stone-700 space-y-1">
          {PUSH_RESULT_LABELS.map(([status, label]) => {
            const count = results.filter(r => r.status === status).length;
            return count ? <li key={status}><strong>{count}</strong> {label}</li> : null;
          })}
          {[...new Set(results.map(r => r.detail).filter(Boolean))].slice(0, 3).map(detail => (
            <li key={detail} className="text-xs text-red-700 break-words">Reason: {detail}</li>
          ))}
        </ul>
        <button onClick={() => setAirtablePushState(null)} className="w-full py-3 btn-stone-dark font-black text-sm uppercase tracking-widest">Close</button>
      </div>
    </div>
  );
}
