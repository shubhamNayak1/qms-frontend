import React, { createContext, useCallback, useContext, useRef, useState } from 'react';

/**
 * Block #30 — ARIA live-region announcer.
 *
 * Non-visual users rely on polite/assertive live regions to hear
 * state changes that aren't their own action: "Saved", "3 rows failed",
 * "CAPA CP-2026-14 opened". Wrap the app with <LiveAnnouncerProvider/>
 * and call useAnnounce()('message') from anywhere.
 *
 * Two side-by-side regions so a second announcement doesn't cancel the
 * first mid-read (a single region swaps and screen readers will cut).
 */
const LiveCtx = createContext({ announce: () => {} });

export const LiveAnnouncerProvider = ({ children }) => {
  const [msgA, setMsgA] = useState('');
  const [msgB, setMsgB] = useState('');
  const flip = useRef(false);

  const announce = useCallback((text) => {
    if (!text) return;
    if (flip.current) setMsgA(text); else setMsgB(text);
    flip.current = !flip.current;
  }, []);

  return (
    <LiveCtx.Provider value={{ announce }}>
      {children}
      <div aria-live="polite" aria-atomic="true"
           style={{ position: 'absolute', width: 1, height: 1, margin: -1, padding: 0,
                    overflow: 'hidden', clip: 'rect(0 0 0 0)', border: 0 }}>
        {msgA}
      </div>
      <div aria-live="polite" aria-atomic="true"
           style={{ position: 'absolute', width: 1, height: 1, margin: -1, padding: 0,
                    overflow: 'hidden', clip: 'rect(0 0 0 0)', border: 0 }}>
        {msgB}
      </div>
    </LiveCtx.Provider>
  );
};

export const useAnnounce = () => useContext(LiveCtx).announce;
