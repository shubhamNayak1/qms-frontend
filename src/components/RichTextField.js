import React, { useMemo, useRef, useState } from 'react';
import ReactQuill, { Quill } from 'react-quill-new';
import 'react-quill-new/dist/quill.snow.css';
import { Box, Button, Typography } from '@mui/material';
import { uploadInlineImageApi } from '../api/dmsApi';
import { showPicture } from './storedPictures';

// Pictures of a record are fetched with the sign-in; see storedPictures.
const QuillImage = Quill.import('formats/image');
class StoredImage extends QuillImage {
  static create(value) {
    const node = super.create(value);
    showPicture(node);
    return node;
  }
}
Quill.register('formats/image', StoredImage, true);
const PICTURES = ['image/png', 'image/jpeg', 'image/gif'];

/**
 * RichTextField — the shared WYSIWYG input used by every QMS form that
 * accepts a long-form narrative (Existing System, Proposed System, Remark,
 * Justification across CC / CAPA / Deviation / Incident / Market Complaint).
 *
 * Powered by react-quill-new (a maintained fork of react-quill with React
 * 18+ support). The toolbar is a one-array config that maps 1:1 to the
 * features the tester requested — heading / size / colour / background /
 * numbered + bullet lists / bold + italic / alignment / link / image /
 * clear-formatting.
 *
 * Image handling:
 *   • A chosen, pasted or dropped picture is uploaded and the text keeps
 *     its address. `onImageUpload(file) => Promise<string>` replaces the
 *     upload, for a caller that keeps its pictures somewhere else.
 *
 * The content is stored as HTML. The backend keeps the existing TEXT
 * columns; the PDF exporter prints plain text with the pictures in it.
 */
const DEFAULT_TOOLBAR = [
  [{ header: [1, 2, 3, false] }],
  [{ size: ['small', false, 'large', 'huge'] }],
  [{ color: [] }, { background: [] }],
  [{ list: 'ordered' }, { list: 'bullet' }],
  ['bold', 'italic'],
  [{ align: ['', 'center', 'right', 'justify'] }],
  ['link', 'image'],
  ['clean'],
];

const RichTextField = ({
  value,
  onChange,
  label,
  required,
  minHeight = 160,
  placeholder,
  onImageUpload,  // optional — see JSDoc above
  disabled,
  readOnly,
  error,          // string | undefined — shows red helper line underneath
  helperText,
  tables,         // optional — adds a table button, and row and column buttons under the text
  maxChars,       // P2 · Batch-2 — optional soft cap; shows "N / maxChars" in the footer.
}) => {
  /* P2 · Batch-2 — word-count helper. Strips the Quill HTML wrapping
     to count the actual human-readable characters. Browsers already
     spell-check contenteditable by default — nothing extra needed. */
  const plainLen = React.useMemo(() => {
    if (!value) return 0;
    const tmp = document.createElement('div');
    tmp.innerHTML = value;
    return (tmp.textContent || '').trim().length;
  }, [value]);
  const overLimit = maxChars != null && plainLen > maxChars;
  const quillRef = useRef(null);
  const [pictureNote, setPictureNote] = useState(null);   // { busy } or { text }

  // Image button handler. Opens a file picker, uploads to the DMS
  // inline-image endpoint (R.2) and inserts the returned URL at the
  // cursor. Callers can override via `onImageUpload(file) => Promise<url>`
  // if they want a different storage target (e.g. a module-specific
  // attachments bucket).
  const pictures = useMemo(() => {
    const upload = onImageUpload
      ? onImageUpload
      : async (file) => {
          const { data } = await uploadInlineImageApi(file);
          return data?.data?.url || data?.url;
        };
    const insert = async (files) => {
      setPictureNote({ busy: true });
      try {
        for (const file of files) {
          const url = await upload(file);   // one after the other, so they keep their order
          const editor = quillRef.current?.getEditor();
          if (!url || !editor) continue;
          const at = editor.getSelection(true)?.index ?? editor.getLength() - 1;
          editor.insertEmbed(at, 'image', url, 'user');
          editor.setSelection(at + 1);
        }
        setPictureNote(null);
      } catch (err) {
        // A caller with its own upload says itself what went wrong.
        setPictureNote(onImageUpload ? null : { text: err.response?.data?.message || 'The picture was not added. Please try again.' });
      }
    };
    const choose = () => {
      const input = document.createElement('input');
      input.setAttribute('type', 'file');
      input.setAttribute('accept', PICTURES.join(','));
      input.onchange = () => insert(Array.from(input.files || []));
      input.click();
    };
    return { choose, insert };
  }, [onImageUpload]);

  const tableTool = (what) => {
    const editor = quillRef.current?.getEditor();
    editor?.focus();
    const table = editor?.getModule('table');
    if (!table) return;
    if (what === 'insert') {
      if (table.getTable()[0]) return;   // no table inside a table
      const { index } = editor.getSelection(true);
      const [line, offset] = editor.getLine(index);
      if (line && line.length() > 1) {   // else the text of this line would end up in the first cell
        const end = index - offset + line.length() - 1;
        editor.insertText(end, '\n', 'user');
        editor.removeFormat(end + 1, 0, 'user');
        editor.setSelection(end + 1, 0, 'user');
      }
      table.insertTable(3, 3);
    } else if (table.getTable()[0]) table[what]();   // only with the cursor in a table
  };
  const hasTable = tables && /<table/i.test(value || '');

  // Without a line after it, nobody could go on writing below a table at the end.
  React.useEffect(() => {
    if (!tables) return undefined;
    const later = setTimeout(() => {   // the editor is made after the first render
      const editor = quillRef.current?.getEditor();
      if (editor?.root.lastElementChild?.tagName === 'TABLE') editor.updateContents([{ retain: editor.getLength() }, { insert: '\n' }], 'silent');
    }, 0);
    return () => clearTimeout(later);
  }, [tables, value]);

  const modules = useMemo(() => ({
    ...(tables && { table: true }),
    toolbar: {
      container: tables ? [...DEFAULT_TOOLBAR.slice(0, -1), ['table'], ...DEFAULT_TOOLBAR.slice(-1)] : DEFAULT_TOOLBAR,
      handlers: { image: pictures.choose, ...(tables && { table: () => tableTool('insert') }) },
    },
    // Pasted and dropped pictures go the same way as chosen ones.
    uploader: { mimetypes: PICTURES, handler: (range, files) => pictures.insert(files) },
    clipboard: {
      // Strip the "msoNormal" style garbage Word pastes bring in; keep
      // paragraph breaks and basic formatting. Prevents hundreds of KB
      // of inline <span style="…"> noise from landing in the DB.
      matchVisual: false,
    },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [pictures, tables]);

  return (
    <Box
      sx={{
        '& .ql-toolbar': {
          borderTopLeftRadius: 4,
          borderTopRightRadius: 4,
          borderColor: error ? 'error.main' : 'divider',
        },
        '& .ql-container': {
          borderBottomLeftRadius: 4,
          borderBottomRightRadius: 4,
          borderColor: error ? 'error.main' : 'divider',
          minHeight,
          fontFamily: 'inherit',
          fontSize: 14,
        },
        '& .ql-editor': {
          minHeight,
        },
        opacity: disabled ? 0.6 : 1,
        pointerEvents: disabled ? 'none' : 'auto',
      }}
    >
      {label && (
        <Typography
          variant="caption"
          sx={{
            display: 'block',
            mb: 0.5,
            color: error ? 'error.main' : 'text.secondary',
            fontSize: 12,
            fontWeight: 500,
          }}
        >
          {label}{required ? ' *' : ''}
        </Typography>
      )}
      {hasTable && !readOnly && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 0.5, mb: 0.5 }}>
          <Typography variant="caption" color="text.secondary" sx={{ mr: 0.5 }}>Table, at the cursor:</Typography>
          {[['insertRowBelow', 'Add row'], ['insertColumnRight', 'Add column'], ['deleteRow', 'Remove row'], ['deleteColumn', 'Remove column'], ['deleteTable', 'Remove table']].map(([what, text]) => (
            <Button key={what} size="small" sx={{ minWidth: 0, px: 1, py: 0.25, fontSize: 12 }} onMouseDown={(e) => e.preventDefault()} onClick={() => tableTool(what)}>{text}</Button>
          ))}
        </Box>
      )}
      <ReactQuill
        ref={quillRef}
        theme="snow"
        value={value || ''}
        onChange={onChange}
        modules={modules}
        placeholder={placeholder}
        readOnly={!!readOnly}
      />
      {pictureNote && (
        <Typography variant="caption" role="status" sx={{ display: 'block', mt: 0.5, color: pictureNote.busy ? 'text.secondary' : 'error.main' }}>
          {pictureNote.busy ? 'Adding the picture…' : pictureNote.text}
        </Typography>
      )}
      {(error || helperText || maxChars != null) && (
        <Box sx={{ display: 'flex', alignItems: 'center', mt: 0.5 }}>
          {(error || helperText) && (
            <Typography
              variant="caption"
              sx={{
                color: error ? 'error.main' : 'text.secondary',
                fontSize: 11,
                flex: 1,
              }}
            >
              {error || helperText}
            </Typography>
          )}
          {maxChars != null && (
            <Typography
              variant="caption"
              sx={{
                ml: 'auto',
                fontSize: 11,
                fontFamily: 'monospace',
                color: overLimit ? 'error.main' : 'text.secondary',
              }}
            >
              {plainLen} / {maxChars}
            </Typography>
          )}
        </Box>
      )}
    </Box>
  );
};

export default RichTextField;
