// Tiny shared store for the AirTable push so its progress/result can show on ANY screen: App.jsx has
// a separate top-level return per screen, so state that only lives inside one of them would vanish
// when the user navigates. App writes to it; AirtablePushToast (mounted once in main.jsx) reads it.
let state = null;
const listeners = new Set();
export const getAirtablePushState = () => state;
export const setAirtablePushState = next => {
  state = typeof next === 'function' ? next(state) : next;
  listeners.forEach(listener => listener());
};
export const subscribeAirtablePush = listener => { listeners.add(listener); return () => listeners.delete(listener); };

// Result labels, in display order.
export const PUSH_RESULT_LABELS = [
  ['updated', 'pushed (first cupping for this Sample ID)'],
  ['archived', 'pushed (previous cupping and PDF moved to Historical Cuppings)'],
  ['filled', 'already up to date — missing PDF/Cupper added'],
  ['unchanged', 'already up to date — nothing to change'],
  ['pdfFailed', 'scores saved, but the PDF upload failed — push again to retry'],
  ['notFound', 'no matching Sample ID found in AirTable'],
  ['ambiguous', 'multiple AirTable rows matched — skipped'],
  ['invalid', 'invalid data — skipped'],
  ['error', 'failed — try again']
];
export const PUSH_PROBLEM_STATUSES = ['pdfFailed', 'notFound', 'ambiguous', 'invalid', 'error'];
