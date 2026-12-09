// A tiny shared store behind the corner "working" pill. Anything slow (talking to Google/AirTable) can
// register itself here; the pill (components/ActivityIndicator.jsx) shows it without blocking the screen.
//   - `active`: operations in flight (the pill appears only if one lasts a moment, so quick ones never flash)
//   - `issue`: the latest problem from a background operation, kept until it succeeds later or is dismissed
// No DOM access here, so it is safe to import from any lib module and from the node tests.
let state = { active: [], issue: null };
let nextId = 1;
const listeners = new Set();
const set = next => { state = next; listeners.forEach(listener => listener()); };

export const getActivityState = () => state;
export const subscribeActivity = listener => { listeners.add(listener); return () => listeners.delete(listener); };
export const dismissActivityIssue = () => { if (state.issue) set({ ...state, issue: null }); };

// reportIssueAs: a key for operations that run in the background (nobody is watching them), so a failure
// is surfaced as an issue. Operations whose caller already shows its own error should leave it unset.
export const trackActivity = async (label, work, { reportIssueAs = '', issueMessage = '', silent = false, shouldReport = () => true } = {}) => {
  const id = nextId++;
  if (!silent) set({ ...state, active: [...state.active, { id, label }] });
  try {
    const result = await work();
    if (reportIssueAs && state.issue?.key === reportIssueAs) set({ ...state, issue: null });
    return result;
  } catch (error) {
    const aborted = error?.name === 'AbortError';
    if (reportIssueAs && !aborted && shouldReport(error)) set({ ...state, issue: { key: reportIssueAs, message: issueMessage || 'Something went wrong. Please try again.' } });
    throw error;
  } finally {
    if (!silent) set({ ...state, active: state.active.filter(entry => entry.id !== id) });
  }
};

export const resetActivityForTests = () => { state = { active: [], issue: null }; listeners.clear(); };
