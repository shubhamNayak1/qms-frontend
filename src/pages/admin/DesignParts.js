import React, { useEffect, useRef } from 'react';
import { Box, Typography } from '@mui/material';
import { UI } from '../../components/ui';

/** Layout shared by the pages that set how PDFs look: settings on the left, a page on the right. */
export const Section = ({ title, subtitle, children }) => (
  <Box sx={{ px: 2.5, py: 2.25, '& + &': { borderTop: `1px solid ${UI.hairline}` } }}>
    <Typography fontWeight={700} sx={{ fontSize: 15 }}>{title}</Typography>
    {subtitle && <Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 1.5 }}>{subtitle}</Typography>}
    {children}
  </Box>
);

export const Row = ({ label, children }) => (
  <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', xl: '110px minmax(0, 1fr)' }, gap: { xs: 0.5, xl: 2 }, alignItems: 'center', py: 0.75 }}>
    <Typography variant="body2" color="text.secondary">{label}</Typography>
    <Box sx={{ minWidth: 0 }}>{children}</Box>
  </Box>
);

export const DesignGrid = ({ children }) => (
  <Box sx={{ display: 'grid', gap: 2.5, alignItems: 'start',
             gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) 280px', xl: 'minmax(0, 1fr) 360px' } }}>{children}</Box>
);

/** Keeps the preview in view while the form scrolls. (CSS sticky can't be
 *  used: the layout's <main> has overflow:auto but the window scrolls.) */
export const PreviewColumn = ({ unsaved, note, children }) => {
  const column = useRef(null);
  const box = useRef(null);
  useEffect(() => {
    const onScroll = () => {
      const col = column.current, el = box.current;
      if (!col || !el) return;
      if (window.innerWidth < 900) { el.style.transform = ''; return; }
      const r = col.getBoundingClientRect();
      const offset = Math.max(0, Math.min(88 - r.top, r.height - el.offsetHeight));
      el.style.transform = offset ? `translateY(${offset}px)` : '';
    };
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    window.addEventListener('resize', onScroll);
    onScroll();
    return () => {
      window.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener('resize', onScroll);
    };
  }, []);
  return (
    <Box ref={column} sx={{ alignSelf: 'stretch' }}>
      <Box ref={box} sx={{ willChange: { md: 'transform' } }}>
        <Typography variant="overline" color="text.secondary">Preview{unsaved ? ' · unsaved' : ''}</Typography>
        <Box sx={{ maxWidth: { xs: 300, md: 'none' }, mx: { xs: 'auto', md: 0 } }}>{children}</Box>
        <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1 }}>{note}</Typography>
      </Box>
    </Box>
  );
};
