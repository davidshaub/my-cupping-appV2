import { trackActivity } from './activityStore.js';

// Public upload endpoint; authorization stays in Google Apps Script.
const DEFAULT_SYNC_URL = 'https://script.google.com/macros/s/AKfycbw3ESzx8hPNN-2fFhIV29K62lXZVavy7dCExB7Lugy3ShIeG__hLEX5sI3stp9Kyj_Lew/exec';
export const SYNC_API_URL = (import.meta.env?.VITE_SYNC_API_URL || DEFAULT_SYNC_URL).replace(/\/$/, '');
const stableJson = value => JSON.stringify(value, (_, item) => item && typeof item === 'object' && !Array.isArray(item)
  ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item);
export const sessionFingerprint = session => stableJson({ syncId: session.syncId, name: session.name, startTime: session.startTime, date: session.date, lexiconMode: session.lexiconMode, samples: session.samples });
export const sessionSyncState = (session, baseline) => {
  if (!session.sessionCode) return 'dirty';
  if (!Number.isSafeInteger(session.sharedRevision)) return 'unknown';
  try {
    const previous = JSON.parse(baseline);
    if (previous?.syncId !== session.syncId || !Array.isArray(previous.samples)) return 'unknown';
    return sessionFingerprint(previous) === sessionFingerprint(session) ? 'current' : 'dirty';
  } catch { return 'unknown'; }
};

export const readScriptResponse = (params, signal, endpoint = SYNC_API_URL, timeoutMs = 20000) => new Promise((resolve, reject) => {
  const callback = `ositoSync${crypto.randomUUID().replace(/-/g, '')}`;
  const script = document.createElement('script');
  const cleanup = () => { clearTimeout(timeout); script.remove(); delete window[callback]; signal?.removeEventListener('abort', abort); };
  const abort = () => { cleanup(); reject(new DOMException('Aborted', 'AbortError')); };
  const timeout = setTimeout(() => { cleanup(); reject(new Error('sharedUnavailable')); }, timeoutMs);
  window[callback] = value => {
    cleanup();
    if (params.action === 'sharedReport' && value?.error) { reject(new Error(value.error === 'invalidAction' ? 'Update the Google Apps Script deployment to enable shared cuppings.' : value.error)); return; }
    if (value?.error) reject(new Error(value.error === 'sharedConflict' ? 'sharedConflict' : ['invalidSession', 'invalidAppData', 'missingColumns', 'duplicateRows', 'duplicateHeaders'].includes(value.error) ? 'sharedInvalidData' : value.error === 'sessionTooLarge' ? 'sharedTooLarge' : 'sharedUnavailable'));
    else resolve(value);
  };
  script.onerror = () => { cleanup(); reject(new Error('sharedUnavailable')); };
  if (signal?.aborted) { abort(); return; }
  signal?.addEventListener('abort', abort, { once: true });
  const url = new URL(endpoint);
  for (const [key, value] of Object.entries({ ...params, callback })) url.searchParams.set(key, value);
  script.src = url.href; script.referrerPolicy = 'no-referrer';
  document.head.appendChild(script);
});

const pause = (ms, signal) => new Promise((resolve, reject) => {
  const abort = () => { clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')); };
  const timer = setTimeout(() => { signal?.removeEventListener('abort', abort); resolve(); }, ms);
  if (signal?.aborted) { abort(); return; }
  signal?.addEventListener('abort', abort, { once: true });
});

export const sessionChanges = (session, previousFingerprint) => {
  let previous;
  try { previous = JSON.parse(previousFingerprint || 'null'); } catch { previous = null; }
  const { samples, ...metadata } = session;
  const metadataKeys = ['syncId', 'name', 'startTime', 'date', 'lexiconMode'];
  const sameMetadata = previous && metadataKeys.every(key => previous[key] === session[key]);
  const prior = new Map((Array.isArray(previous?.samples) ? previous.samples : []).map((sample, index) => [sample.syncId, { sample, index }]));
  const changed = samples.filter((sample, index) => {
    const old = prior.get(sample.syncId);
    return !sameMetadata || !old || old.index !== index || stableJson(old.sample) !== stableJson(sample);
  });
  return { ...metadata, samples: changed, positions: Object.fromEntries(samples.map((sample, index) => [sample.syncId, index + 1])) };
};

export const saveSharedSessions = (sessions, signal, fetcher = fetch, endpoint = SYNC_API_URL, reader = readScriptResponse) => trackActivity(
  'Saving to spreadsheet',
  () => uploadSharedSessions(sessions, signal, fetcher, endpoint, reader),
  { reportIssueAs: 'spreadsheet-sync', shouldReport: error => error?.message !== 'sharedConflict', issueMessage: 'Couldn’t save to the spreadsheet. Your cupping is safe on this device and will retry automatically.' }
);
const uploadSharedSessions = async (sessions, signal, fetcher, endpoint, reader) => {
  const requestId = crypto.randomUUID();
  const body = JSON.stringify({ protocol: 2, requestId, sessions });
  if (new TextEncoder().encode(body).length > 1000000) throw new Error('sharedTooLarge');
  try {
    await fetcher(endpoint, { method: 'POST', mode: 'no-cors', credentials: 'omit', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body, signal: AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(25000)]) });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    // A lost response can still mean the server saved it. Check the receipt.
  }
  // An opaque POST response is not proof of a save. Require a server receipt.
  for (let attempt = 0; attempt < 8; attempt++) {
    const result = await reader({ action: 'receipt', requestId }, signal, endpoint);
    if (Array.isArray(result.saved) && sessions.every(session => result.saved.includes(session.syncId))) return result;
    if (!result.pending) throw new Error('sharedUnavailable');
    await pause(1500, signal);
  }
  throw new Error('sharedUnavailable');
};
