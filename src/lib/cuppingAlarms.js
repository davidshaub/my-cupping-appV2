// When the cupping timer's chimes are due. Pure functions, so they can be tested without a browser.
// `timer` is App's cupping timer state: { status, startedAt, accumulatedMs, chimedCrust, chimedReady }.
export const CRUST_BREAK_MS = 4 * 60 * 1000;

export const elapsedMs = (timer, now) => timer.accumulatedMs + (timer.status === 'running' && timer.startedAt ? now - timer.startedAt : 0);

export const dueChimes = (timer, readyMs, now) => {
  const elapsed = elapsedMs(timer, now);
  return {
    crust: !timer.chimedCrust && elapsed >= CRUST_BREAK_MS,
    ready: !timer.chimedReady && elapsed >= readyMs
  };
};

// Milliseconds until the next chime that hasn't rung yet, or null if none is coming.
export const msUntilNextChime = (timer, readyMs, now) => {
  if (timer.status !== 'running') return null;
  const targets = [!timer.chimedCrust && CRUST_BREAK_MS, !timer.chimedReady && readyMs].filter(Boolean);
  return targets.length ? Math.max(0, Math.min(...targets) - elapsedMs(timer, now)) : null;
};
