// Keeps the Panel Reports list and opened reports on this device so they open instantly. Saved reports
// are fixed snapshots, so a cached copy never goes stale; only the list and report names can change.
// Stored in IndexedDB (not localStorage), so it can never crowd out the sessions saved in localStorage.
// A cache must never break the app: every failure here quietly turns into "not cached".
const DB_NAME = 'osito-panel-cache', STORE = 'kv', MAX_REPORTS = 30;

const idbStore = () => {
  if (typeof indexedDB === 'undefined') return null;
  let opened = null;
  const open = () => opened ||= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const run = (mode, action) => open().then(db => new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode), request = action(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(request?.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  }));
  return {
    get: key => run('readonly', store => store.get(key)),
    set: (key, value) => run('readwrite', store => store.put(value, key)),
    del: key => run('readwrite', store => store.delete(key)),
    clear: () => run('readwrite', store => store.clear())
  };
};

export const createPanelCache = (kv = idbStore()) => {
  const safe = async (fallback, work) => { if (!kv) return fallback; try { return await work(); } catch { return fallback; } };
  const index = async () => (await kv.get('index')) || [];
  return {
    getList: () => safe(null, async () => (await kv.get('list')) || null),
    setList: list => safe(undefined, () => kv.set('list', list)),
    getPanel: id => safe(null, async () => (await kv.get('panel:' + id)) || null),
    setPanel: (id, panel) => safe(undefined, async () => {
      await kv.set('panel:' + id, panel);
      const order = [id, ...(await index()).filter(item => item !== id)];
      for (const old of order.slice(MAX_REPORTS)) await kv.del('panel:' + old);
      await kv.set('index', order.slice(0, MAX_REPORTS));
    }),
    // Renaming changes the title inside the stored report too, so a reopened copy shows the new name.
    renamePanel: (id, title) => safe(undefined, async () => {
      const panel = await kv.get('panel:' + id);
      if (panel) await kv.set('panel:' + id, { ...panel, title });
    }),
    clear: () => safe(undefined, () => kv.clear())
  };
};

export const panelCache = createPanelCache();
