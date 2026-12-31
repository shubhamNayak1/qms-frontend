import React, { useState } from 'react';
import { Box, Button, FormControlLabel, MenuItem, Stack, Switch, TextField } from '@mui/material';
import { Add as AddIcon } from '@mui/icons-material';
import { addProgramContentApi } from '../../api/lmsApi';
import { DocumentPicker } from '../dms/ChangeViews';
import { useAuth } from '../../store/AuthContext';

const EMPTY = { contentType: 'TEXT', title: '', body: '', doc: null, required: true };

/** What trainees read: a text, a web link or a document from the DMS. `save` runs the call and returns true when it worked. */
const AddMaterial = ({ programId, save }) => {
  const { hasProduct } = useAuth();
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  if (!form) return <Button size="small" startIcon={<AddIcon />} onClick={() => setForm(EMPTY)}>Add material</Button>;

  const { contentType: type, body, doc } = form;
  const title = form.title.trim() || (type === 'DOCUMENT' ? doc?.title || '' : '');
  const badLink = type === 'EXTERNAL_LINK' && !!body.trim() && !/^https?:\/\//i.test(body.trim());
  const ready = title && (type === 'DOCUMENT' ? doc : body.trim()) && !badLink;

  const add = async () => {
    setBusy(true);
    const what = type === 'DOCUMENT' ? { dmsDocumentId: doc.id, dmsDocNumber: doc.docNumber, dmsDocVersion: doc.version }
      : type === 'TEXT' ? { inlineContent: body.trim() } : { contentUrl: body.trim() };
    if (await save(() => addProgramContentApi(programId, { title, contentType: type, required: form.required, ...what }))) setForm(null);
    setBusy(false);
  };

  return (
    <Stack spacing={1.5} sx={{ p: 1.5, mb: 1, border: '1px solid', borderColor: 'divider', borderRadius: 2 }}>
      <TextField select size="small" label="Kind" value={type} onChange={set('contentType')}>
        <MenuItem value="TEXT">Text to read</MenuItem>
        <MenuItem value="EXTERNAL_LINK">Web link</MenuItem>
        {hasProduct('DMS') && <MenuItem value="DOCUMENT">Document from the DMS</MenuItem>}
      </TextField>
      {type === 'DOCUMENT' && <DocumentPicker label="Document" value={doc} onChange={(d) => setForm((f) => ({ ...f, doc: d }))} />}
      <TextField size="small" label="Title" value={form.title} onChange={set('title')} placeholder={type === 'DOCUMENT' ? doc?.title : undefined} />
      {type !== 'DOCUMENT' && (
        <TextField size="small" label={type === 'TEXT' ? 'Text' : 'Web address'} value={body} onChange={set('body')}
                   multiline={type === 'TEXT'} minRows={type === 'TEXT' ? 3 : undefined}
                   error={badLink} helperText={badLink ? 'Start with http:// or https://' : undefined} />
      )}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <FormControlLabel sx={{ flex: 1 }} label="Must be read"
                          control={<Switch size="small" checked={form.required} onChange={(e) => setForm((f) => ({ ...f, required: e.target.checked }))} />} />
        <Button size="small" onClick={() => setForm(null)}>Cancel</Button>
        <Button size="small" variant="contained" disabled={!ready || busy} onClick={add}>Add</Button>
      </Box>
    </Stack>
  );
};

export default AddMaterial;
