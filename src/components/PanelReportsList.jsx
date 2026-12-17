import React, { useEffect, useRef, useState } from 'react';
import { collaborationRequest } from '../lib/collaboration';
import { panelCache } from '../lib/panelCache';
import { filterPanelReports, panelReportDateLabel, panelReportName } from '../lib/panelReports';

const PREFETCH_COUNT = 3;

// Osito Mode: saved Panel Reports as a simple searchable list (name, date, coffees) - no long IDs.
// Speed: the list and opened reports are kept on this device (panelCache), so they appear instantly and
// refresh quietly; rename/remove update the screen at once and save in the background (undone on failure).
export default function PanelReportsList({ password, onOpen, onNew, onRecallById }) {
  const [reports, setReports] = useState(null), [query, setQuery] = useState(''), [error, setError] = useState('');
  const [busyId, setBusyId] = useState(''), [renaming, setRenaming] = useState(null), [confirmHide, setConfirmHide] = useState('');
  const live = useRef(true), edits = useRef(0), prefetching = useRef(new Set()), listRef = useRef(null);
  listRef.current = reports;
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);

  const request = async (action, data, options) => {
    try { return await collaborationRequest(action, { password, ...data }, options); }
    catch (err) { return { failed: err.message || 'Something went wrong. Please try again.' }; }
  };

  // Quietly warm the cache with the newest reports so opening them is instant too.
  const prefetch = async list => {
    for (const report of list.slice(0, PREFETCH_COUNT)) {
      if (!live.current) return;
      if (prefetching.current.has(report.id) || await panelCache.getPanel(report.id)) continue;
      prefetching.current.add(report.id);
      const result = await request('loadPanel', { panelId: report.id }, { silent: true });
      if (result?.panel) await panelCache.setPanel(report.id, result.panel);
    }
  };

  useEffect(() => {
    let current = true;
    (async () => {
      const cached = await panelCache.getList();
      if (current && cached && listRef.current === null) setReports(cached);
      const startedAt = edits.current;
      const result = await request('listPanels', {});
      if (!current || !live.current) return;
      if (result.failed) { setError(cached ? `Couldn’t refresh the list (${result.failed}). Showing your saved copy.` : result.failed); return; }
      setError('');
      // If you renamed/removed something while this was loading, keep your newer on-screen list.
      if (edits.current === startedAt) { setReports(result.panels || []); panelCache.setList(result.panels || []); }
      prefetch(result.panels || []);
    })();
    return () => { current = false; };
  }, []);

  const open = async report => {
    const cached = await panelCache.getPanel(report.id);
    if (cached) { onOpen({ ...cached, title: report.title || cached.title }, report.id); return; }
    setBusyId(report.id); setError('');
    const result = await request('loadPanel', { panelId: report.id });
    if (!live.current) return;
    setBusyId('');
    if (result.failed) { setError(result.failed); return; }
    if (!Array.isArray(result.panel?.coffees)) { setError('Unable to read this Panel Report.'); return; }
    panelCache.setPanel(report.id, result.panel);
    onOpen(result.panel, report.id);
  };

  const rename = async report => {
    const title = renaming.title.trim();
    if (!title) { setError('Enter a name for this report.'); return; }
    const previous = report.title;
    edits.current++; setError(''); setRenaming(null);
    setReports(list => list.map(item => item.id === report.id ? { ...item, title } : item));
    panelCache.renamePanel(report.id, title);
    const result = await request('renamePanel', { panelId: report.id, title });
    if (!result.failed) return;
    setReports(list => list.map(item => item.id === report.id ? { ...item, title: previous } : item));
    panelCache.renamePanel(report.id, previous);
    if (live.current) setError(`Couldn’t rename “${panelReportName(report)}” — it was put back. ${result.failed}`);
  };

  const hide = async report => {
    const index = reports.findIndex(item => item.id === report.id);
    edits.current++; setError(''); setConfirmHide('');
    setReports(list => list.filter(item => item.id !== report.id));
    const result = await request('hidePanel', { panelId: report.id });
    if (!result.failed) return;
    setReports(list => list.some(item => item.id === report.id) ? list : [...list.slice(0, index), report, ...list.slice(index)]);
    if (live.current) setError(`Couldn’t remove “${panelReportName(report)}” — it was put back. ${result.failed}`);
  };

  const visible = reports ? filterPanelReports(reports, query) : [];
  return <div className="collab-panel-list">
    <div className="collab-row"><h1>Panel Reports</h1><div className="collab-actions"><button type="button" className="collab-primary" onClick={onNew}>+ New report</button><button type="button" onClick={onRecallById}>Open by Report ID</button></div></div>
    <div className="collab-search">
      <input type="search" aria-label="Search Panel Reports" placeholder="Search by name, coffee, Osito ID or cupper" value={query} onChange={event => setQuery(event.target.value)} />
    </div>
    {error && <p className="collab-error" role="alert">{error}</p>}
    {!reports && !error && <p className="collab-muted" role="status">Loading reports…</p>}
    {reports && !reports.length && <p className="collab-muted">No saved Panel Reports yet. Tap “+ New report” to build one.</p>}
    {reports && reports.length > 0 && !visible.length && <p className="collab-muted">No reports match “{query}”.</p>}
    <ul>
      {visible.map(report => {
        const busy = busyId === report.id;
        const line = [panelReportDateLabel(report), `${report.coffeeCount} ${report.coffeeCount === 1 ? 'coffee' : 'coffees'}`].filter(Boolean).join(' · ');
        return <li key={report.id} className="collab-panel-list-row">
          {renaming?.id === report.id
            ? <form onSubmit={event => { event.preventDefault(); rename(report); }}>
                <label>Report name<input autoFocus maxLength={160} value={renaming.title} onChange={event => setRenaming({ id: report.id, title: event.target.value })} /></label>
                <div className="collab-actions"><button type="submit" className="collab-primary">Save name</button><button type="button" onClick={() => setRenaming(null)}>Cancel</button></div>
              </form>
            : <>
                <button type="button" className="collab-panel-open" disabled={busy} onClick={() => open(report)}>
                  <strong>{panelReportName(report)}</strong>
                  <small>{busy ? 'Opening…' : line}</small>
                  {report.names?.length > 0 && <small>{report.names.join(' · ')}</small>}
                </button>
                {confirmHide === report.id
                  ? <div className="collab-actions" role="group" aria-label="Confirm removing report">
                      <span className="collab-muted">Remove from this list? It stays in the Osito Panel Reports sheet.</span>
                      <button type="button" className="collab-primary" onClick={() => hide(report)}>Remove</button>
                      <button type="button" onClick={() => setConfirmHide('')}>Cancel</button>
                    </div>
                  : <div className="collab-actions">
                      <button type="button" onClick={() => { setConfirmHide(''); setRenaming({ id: report.id, title: panelReportName(report) }); }}>Rename</button>
                      <button type="button" onClick={() => { setRenaming(null); setConfirmHide(report.id); }}>Remove</button>
                    </div>}
              </>}
        </li>;
      })}
    </ul>
  </div>;
}
