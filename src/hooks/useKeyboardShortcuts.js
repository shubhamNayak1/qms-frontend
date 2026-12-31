import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../store/AuthContext';

/**
 * Block #29 — single global keyboard-shortcut hook.
 *
 * Shortcuts:
 *   /    focus the Cmd/Ctrl-K palette's text field (reuses Block #28)
 *   n    create new — navigates to the active module's /new route when
 *        the current path already sits inside a module (/qms/*, /dms/*);
 *        otherwise opens the QMS dashboard
 *   g d  dashboard                (two-key chord with 1.2s window)
 *   g q  QMS
 *   g l  LMS
 *   g a  Audit
 *   ?    help overlay (toggled; state returned)
 *
 * Shortcuts never fire while the user is typing into an input/textarea/
 * contenteditable so they don't eat regular keys.
 */
export const useKeyboardShortcuts = () => {
  const navigate = useNavigate();
  const { hasProduct } = useAuth();
  const [helpOpen, setHelpOpen] = useState(false);
  const [chord, setChord]       = useState(null);

  const inEditable = useCallback((el) => {
    if (!el) return false;
    const tag = (el.tagName || '').toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
  }, []);

  useEffect(() => {
    let chordTimer;
    const handler = (e) => {
      if (inEditable(e.target)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      // Chord resolution (second key after 'g').
      if (chord === 'g') {
        const map = { d: '/dashboard', a: '/audit', ...(hasProduct('QMS') && { q: '/qms' }), ...(hasProduct('LMS') && { l: '/lms' }) };
        const target = map[e.key.toLowerCase()];
        clearTimeout(chordTimer);
        setChord(null);
        if (target) { e.preventDefault(); navigate(target); }
        return;
      }

      const k = e.key;
      if (k === '?') { e.preventDefault(); setHelpOpen(v => !v); return; }
      if (k === '/') {
        // Dispatch the same Cmd+K that the Block #28 palette listens on.
        e.preventDefault();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true }));
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true }));
        return;
      }
      if (k.toLowerCase() === 'n') {
        e.preventDefault();
        const path = window.location.pathname;
        if (path.startsWith('/qms'))      navigate('/qms/capa/new');
        else if (path.startsWith('/dms')) navigate('/dms?new=1');
        else if (hasProduct('QMS'))       navigate('/qms');
        return;
      }
      if (k.toLowerCase() === 'g') {
        setChord('g');
        clearTimeout(chordTimer);
        chordTimer = setTimeout(() => setChord(null), 1200);
      }
    };
    document.addEventListener('keydown', handler);
    return () => { document.removeEventListener('keydown', handler); clearTimeout(chordTimer); };
  }, [chord, inEditable, navigate, hasProduct]);

  return { helpOpen, setHelpOpen };
};
