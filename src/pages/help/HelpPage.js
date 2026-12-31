import React, { useState } from 'react';
import {
  Accordion, AccordionDetails, AccordionSummary, Box, Button, Stack, TextField, Typography,
} from '@mui/material';
import { ExpandMore as ExpandIcon, Print as PrintIcon } from '@mui/icons-material';
import PageHeader from '../../components/PageHeader';
import { useAuth } from '../../store/AuthContext';
import { TOPICS } from './topics';

/** The user guide. Only the products of this installation are described. */
const HelpPage = () => {
  const { hasProduct } = useAuth();
  const [find, setFind] = useState('');
  const [open, setOpen] = useState({});
  const word = find.trim().toLowerCase();
  const has = (text) => text.toLowerCase().includes(word);

  const parts = TOPICS.filter((p) => !p.product || hasProduct(p.product))
    .map((p) => ({ ...p, topics: p.topics.filter((t) => (!t.products || t.products.some(hasProduct))
      && (!word || has(t.title) || t.steps.some(has))) }))
    .filter((p) => p.topics.length > 0);
  const print = () => {
    setFind('');
    setOpen(Object.fromEntries(TOPICS.flatMap((p) => p.topics.map((t) => [t.title, true]))));
    setTimeout(() => window.print(), 500);
  };

  return (
    <Box sx={{ maxWidth: 900 }}>
      <PageHeader title="Help" subtitle="How to do the everyday work in this system" />
      <Stack direction="row" spacing={1.5} sx={{ mb: 3 }}>
        <TextField size="small" fullWidth label="Find in the guide" value={find} onChange={(e) => setFind(e.target.value)} />
        <Button variant="outlined" startIcon={<PrintIcon />} onClick={print} sx={{ whiteSpace: 'nowrap' }}>Print guide</Button>
      </Stack>
      {parts.map((p) => (
        <Box key={p.title} sx={{ mb: 3 }}>
          <Typography variant="h6" sx={{ mb: 1 }}>{p.title}</Typography>
          {p.topics.map((t) => (
            <Accordion key={t.title} disableGutters variant="outlined" expanded={!!word || !!open[t.title]}
                       onChange={(_, v) => setOpen((o) => ({ ...o, [t.title]: v }))}>
              <AccordionSummary expandIcon={<ExpandIcon />}><Typography fontWeight={600}>{t.title}</Typography></AccordionSummary>
              <AccordionDetails>
                <Box component="ol" sx={{ m: 0, pl: 2.5, '& li': { mb: 0.75 } }}>
                  {t.steps.map((s) => <Typography key={s} component="li" variant="body2">{s}</Typography>)}
                </Box>
              </AccordionDetails>
            </Accordion>
          ))}
        </Box>
      ))}
      {parts.length === 0 && <Typography color="text.secondary">Nothing found for “{find}”.</Typography>}
    </Box>
  );
};

export default HelpPage;
