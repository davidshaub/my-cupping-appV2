import { useEffect } from 'react';
import { getChimesEnabled, getReadyMinutes } from '../lib/collaboration';
import { dueChimes, msUntilNextChime } from '../lib/cuppingAlarms';

// Rings the cupping timer's chimes. Lives in App (not in the timer widget) so a chime still rings on
// time while another screen of the app is showing. Three things help it be heard:
//   - one exact timeout per chime, which browsers still run when the tab is behind another app on a computer
//   - a pop-up notification if you're not looking at the app (computers, once you've allowed it)
//   - keeping the screen awake until the last chime has rung, so the device doesn't sleep on its own
// A web app can't ring while an iPad is locked or showing another app; the chime then rings on return.
export default function useCuppingAlarms(timer, setTimer, audioRef, t) {
  const readyMs = getReadyMinutes() * 60 * 1000;

  useEffect(() => {
    if (timer.status !== 'running') return undefined;
    let timeout, rang = false;
    const ring = due => {
      if (!getChimesEnabled()) return;
      const audio = audioRef.current;
      if (audio) { audio.currentTime = 0; audio.play().catch(() => {}); }
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted' && (document.hidden || !document.hasFocus())) {
        // silent: the app's own chime is the sound. Some mobile browsers don't allow this form at all.
        try { new Notification(t(due.ready ? 'chimeReadyNotice' : 'chimeCrustNotice'), { silent: true, tag: 'cupping-timer' }); } catch { /* chime and on-screen pulse still happen */ }
      }
    };
    const check = () => {
      if (rang) return;
      const due = dueChimes(timer, readyMs, Date.now());
      if (due.crust || due.ready) {
        rang = true;
        ring(due);
        setTimer(current => ({ ...current, chimedCrust: current.chimedCrust || due.crust, chimedReady: current.chimedReady || due.ready }));
        return;
      }
      clearTimeout(timeout);
      const wait = msUntilNextChime(timer, readyMs, Date.now());
      if (wait !== null) timeout = setTimeout(check, wait + 50);
    };
    check();
    // A sleeping device pauses timeouts, so re-check the moment the app is back in front.
    const recheck = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', recheck);
    window.addEventListener('focus', recheck);
    window.addEventListener('pageshow', recheck);
    return () => {
      clearTimeout(timeout);
      document.removeEventListener('visibilitychange', recheck);
      window.removeEventListener('focus', recheck);
      window.removeEventListener('pageshow', recheck);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timer, readyMs]);

  const keepAwake = getChimesEnabled() && msUntilNextChime(timer, readyMs, Date.now()) !== null;
  useEffect(() => {
    if (!keepAwake || !navigator.wakeLock) return undefined;
    let lock = null, cancelled = false;
    // The browser drops the lock whenever the app is hidden, so ask again each time it comes back.
    const acquire = async () => {
      if (document.visibilityState !== 'visible' || (lock && !lock.released)) return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (cancelled) next.release().catch(() => {}); else lock = next;
      } catch { /* e.g. Low Power Mode - the screen may sleep as before */ }
    };
    acquire();
    document.addEventListener('visibilitychange', acquire);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', acquire);
      lock?.release().catch(() => {});
    };
  }, [keepAwake]);
}
