import React, { useState } from 'react';
import { Alert, Box, Button, IconButton, List, ListItemButton, TextField, Tooltip, Typography } from '@mui/material';
import { Add as AddIcon, ArrowDownward as DownIcon, ArrowUpward as UpIcon, RemoveCircleOutline as TakeOutIcon } from '@mui/icons-material';
import RichTextField from '../../components/RichTextField';

let last = 0;
/** Sections with a key of their own, so that moving one keeps its editor. */
export const toSections = (list) => (list?.length ? list : [{ title: '', html: '' }]).map((s) => ({ key: ++last, title: s.title || '', html: s.html || '' }));
export const fromSections = (sections) => sections.map(({ title, html }) => ({ title: title.trim(), html }));
const textOf = (html) => { const d = document.createElement('div'); d.innerHTML = html || ''; return (d.textContent || '').trim() || d.querySelector('img') ? 'x' : ''; };
/** What stops saving, or null. */
export const sectionsProblem = (sections) => (sections.some((s) => !s.title.trim()) ? 'Every section needs a heading.' : null);

const MAX_SIDE = 1600;
/** Pictures go into the text itself, made smaller when they are large. */
const pictureToText = (file) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    URL.revokeObjectURL(url);
    const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale)); canvas.height = Math.max(1, Math.round(img.height * scale));
    const jpg = file.type === 'image/jpeg';
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    resolve(canvas.toDataURL(jpg ? 'image/jpeg' : 'image/png', 0.88));
  };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('unreadable')); };
  img.src = url;
});

/** Writes a document: headings on the left, the text of the chosen one on the right.
 *  onChange(update, byHand): byHand is false when only the editor tidied up the text. */
const SectionsEditor = ({ sections, onChange }) => {
  const [chosen, setChosen] = useState(null);
  const [problem, setProblem] = useState(null);
  const at = Math.max(0, sections.findIndex((s) => s.key === chosen));
  const section = sections[at];
  const change = (part, byHand = true) => onChange((all) => all.map((s) => (s.key === section.key ? { ...s, ...part } : s)), byHand);
  const move = (by) => onChange((all) => { const next = [...all]; [next[at], next[at + by]] = [next[at + by], next[at]]; return next; });
  const add = () => { const [s] = toSections([]); onChange((all) => [...all.slice(0, at + 1), s, ...all.slice(at + 1)]); setChosen(s.key); };
  const takeOut = () => {
    if (textOf(section.html) && !window.confirm(`Take out “${section.title || 'this section'}” with its text?`)) return;
    setChosen(sections[at + 1]?.key ?? sections[at - 1]?.key); onChange((all) => all.filter((s) => s.key !== section.key));
  };
  const picture = async (file) => {
    setProblem(null);
    try { return await pictureToText(file); } catch (err) { setProblem('This picture could not be read. Use PNG or JPG.'); throw err; }
  };
  if (!section) return null;
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '230px minmax(0, 1fr)' }, gap: 2.5, alignItems: 'start' }}>
      <Box>
        <Typography variant="overline" color="text.secondary">Sections</Typography>
        <List dense disablePadding aria-label="Sections">
          {sections.map((s, i) => (
            <ListItemButton key={s.key} selected={i === at} onClick={() => setChosen(s.key)} sx={{ borderRadius: 1.5, py: 0.75, px: 1.25 }}>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" fontWeight={i === at ? 700 : 500} noWrap>{i + 1}. {s.title || 'No heading yet'}</Typography>
                {!textOf(s.html) && <Typography variant="caption" color="text.secondary">Empty</Typography>}
              </Box>
            </ListItemButton>
          ))}
        </List>
        <Button size="small" startIcon={<AddIcon />} onClick={add} disabled={sections.length >= 60} sx={{ mt: 0.5 }}>Add section</Button>
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Box sx={{ display: 'flex', gap: 0.5, alignItems: 'center', mb: 1.5 }}>
          <TextField label="Heading" size="small" fullWidth required value={section.title} onChange={(e) => change({ title: e.target.value })} inputProps={{ maxLength: 200 }} />
          <Tooltip title="Move up"><span><IconButton size="small" aria-label="Move section up" onClick={() => move(-1)} disabled={at === 0}><UpIcon fontSize="small" /></IconButton></span></Tooltip>
          <Tooltip title="Move down"><span><IconButton size="small" aria-label="Move section down" onClick={() => move(1)} disabled={at === sections.length - 1}><DownIcon fontSize="small" /></IconButton></span></Tooltip>
          <Tooltip title="Take out this section"><span><IconButton size="small" aria-label="Take out this section" onClick={takeOut} disabled={sections.length === 1}><TakeOutIcon fontSize="small" /></IconButton></span></Tooltip>
        </Box>
        {problem && <Alert severity="error" sx={{ mb: 1 }} onClose={() => setProblem(null)}>{problem}</Alert>}
        <RichTextField key={section.key} value={section.html} onChange={(html, _, source) => change({ html }, source === 'user')} minHeight={280} tables onImageUpload={picture}
                       placeholder="Write the text of this section" />
      </Box>
    </Box>
  );
};

export default SectionsEditor;
