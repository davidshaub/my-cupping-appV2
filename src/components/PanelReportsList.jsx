import React, { useEffect, useRef, useState } from 'react';
import { collaborationRequest } from '../lib/collaboration';
import { filterPanelReports, panelReportDateLabel, panelReportName } from '../lib/panelReports';

// Osito Mode: saved Panel Reports as a simple searchable list (name, date, coffees) - no long IDs.
export default function PanelReportsList({ password, onOpen }) {
  const [reports, setReports] = useState(null), [query, setQuery] = useState(''), [error, setError] = useState('');
  const [busyId, setBusyId] = useState(''), [renaming, setRenaming] = useState(null), [confirmHide, setConfirmHide] = useState('');
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);

  const request = async (action, data) => {
    setError('');
    try { return await collaborationRequest(action, { password, ...data }); }
    catch (err) { if (live.current) setError(err.message || 'Something went wrong. Please try again.'); return null; }
  };
  const refresh = async () => {
    const result = await request('listPanels', {});
    if (live.current && result) setReports(result.panels || []);
  };
  useEffect(() => { refresh(); }, []);

  const open = async report => {
    setBusyId(report.id);
    const result = await request('loadPanel', { panelId: report.id });
    if (!live.current) return;
    setBusyId('');
    if (!result?.panel || !Array.isArray(result.panel.coffees)) { if (result) setError('Unable to read this Panel Report.'); return; }
    onOpen(result.panel, report.id);
  };
  const rename = async report => {
    const title = renaming.title.trim();
    if (!title) { setError('Enter a name for this report.'); return; }
    setBusyId(report.id);
    const result = await request('renamePanel', { panelId: report.id, title });
    if (!live.current) return;
    setBusyId('');
    if (result) { setReports(previous => previous.map(item => item.id === report.id ? { ...item, title } : item)); setRenaming(null); }
  };
  const hide = async report => {
    setBusyId(report.id);
    const result = await request('hidePanel', { panelId: report.id });
    if (!live.current) return;
    setBusyId('');
    if (result) { setReports(previous => previous.filter(item => item.id !== report.id)); setConfirmHide(''); }
  };

  const visible = reports ? filterPanelReports(reports, query) : [];
  return <div className="collab-panel-list">
    <h1>Panel Reports</h1>
    <div className="collab-search">
      <input type="search" aria-label="Search Panel Reports" placeholder="Search by name, coffee, Osito ID or cupper" value={query} onChange={event => setQuery(event.target.value)} />
    </div>
    {error && <p className="collab-error" role="alert">{error}</p>}
    {!reports && !error && <p className="collab-muted" role="status">Loading reports…</p>}
    {reports && !reports.length && <p className="collab-muted">No saved Panel Reports yet. Build one from Settings → Panel Reports.</p>}
    {reports && reports.length > 0 && !visible.length && <p className="collab-muted">No reports match “{query}”.</p>}
    <ul>
      {visible.map(report => {
        const busy = busyId === report.id;
        const line = [panelReportDateLabel(report), `${report.coffeeCount} ${report.coffeeCount === 1 ? 'coffee' : 'coffees'}`].filter(Boolean).join(' · ');
        return <li key={report.id} className="collab-panel-list-row">
          {renaming?.id === report.id
            ? <form onSubmit={event => { event.preventDefault(); if (!busy) rename(report); }}>
                <label>Report name<input autoFocus maxLength={160} value={renaming.title} onChange={event => setRenaming({ id: report.id, title: event.target.value })} /></label>
                <div className="collab-actions"><button type="submit" className="collab-primary" disabled={busy}>Save name</button><button type="button" disabled={busy} onClick={() => setRenaming(null)}>Cancel</button></div>
              </form>
            : <>
                <button type="button" className="collab-panel-open" disabled={busy} onClick={() => open(report)}>
                  <strong>{panelReportName(report)}</strong>
                  <small>{line}</small>
                  {report.names?.length > 0 && <small>{report.names.join(' · ')}</small>}
                </button>
                {confirmHide === report.id
                  ? <div className="collab-actions" role="group" aria-label="Confirm removing report">
                      <span className="collab-muted">Remove from this list? It stays in the Osito Panel Reports sheet.</span>
                      <button type="button" className="collab-primary" disabled={busy} onClick={() => hide(report)}>{busy ? 'Removing…' : 'Remove'}</button>
                      <button type="button" disabled={busy} onClick={() => setConfirmHide('')}>Cancel</button>
                    </div>
                  : <div className="collab-actions">
                      <button type="button" disabled={busy} onClick={() => { setConfirmHide(''); setRenaming({ id: report.id, title: panelReportName(report) }); }}>Rename</button>
                      <button type="button" disabled={busy} onClick={() => { setRenaming(null); setConfirmHide(report.id); }}>Remove</button>
                    </div>}
              </>}
        </li>;
      })}
    </ul>
  </div>;
}
