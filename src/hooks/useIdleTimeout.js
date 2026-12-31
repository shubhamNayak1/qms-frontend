import { useCallback, useEffect, useRef, useState } from 'react';

const ACTIVITY_EVENTS = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click', 'wheel'];

// Shared by all tabs of this browser: work in one tab keeps the others signed in.
const LAST_ACTIVE = 'qms_last_active';
const lastActive = () => Number(localStorage.getItem(LAST_ACTIVE)) || Date.now();
const markActive = () => localStorage.setItem(LAST_ACTIVE, String(Date.now()));

/**
 * Calls `onIdle` after `idleMs` without any activity in any tab. In the last
 * `warnMs` it returns the seconds left, and only `stay` keeps the session then.
 * While the person is active it calls `onPing` every two minutes, so that the
 * server knows about someone who is only typing.
 */
const useIdleTimeout = ({ idleMs, warnMs, onIdle, onPing }) => {
  const [secondsLeft, setSecondsLeft] = useState(null);
  const warning = useRef(false);

  const stay = useCallback(() => { markActive(); warning.current = false; setSecondsLeft(null); }, []);

  useEffect(() => {
    markActive();
    let marked = Date.now();
    let pinged = Date.now();
    const onActivity = () => {
      if (warning.current || Date.now() - marked < 1000) return;
      marked = Date.now();
      markActive();
    };
    const timer = setInterval(() => {
      const idle = Date.now() - lastActive();
      if (idle >= idleMs) { clearInterval(timer); onIdle(); return; }
      warning.current = idle >= idleMs - warnMs;
      setSecondsLeft(warning.current ? Math.ceil((idleMs - idle) / 1000) : null);
      if (marked > pinged && Date.now() - pinged > 120_000) { pinged = Date.now(); onPing(); }
    }, 1000);
    ACTIVITY_EVENTS.forEach((evt) => window.addEventListener(evt, onActivity, { passive: true }));
    return () => {
      clearInterval(timer);
      ACTIVITY_EVENTS.forEach((evt) => window.removeEventListener(evt, onActivity));
    };
  }, [idleMs, warnMs, onIdle, onPing]);

  return { secondsLeft, stay };
};

export default useIdleTimeout;
