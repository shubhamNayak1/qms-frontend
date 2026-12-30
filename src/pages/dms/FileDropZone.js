import React, { useRef } from 'react';
import { Box, Chip, Typography } from '@mui/material';
import { CloudUpload as UploadIcon, InsertDriveFile as FileIcon } from '@mui/icons-material';

/** File types DMS stores — same list as dms.upload.allowed-mime-types on the server. */
export const FILE_ACCEPT = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.jpeg';

/** Same limit as the server (dms.upload.max-file-size-bytes). */
const MAX_MB = 50;

export const isPdfFile = (f) => /\.pdf$/i.test(f?.name || '');

/** Why this file can't be uploaded, or null. */
export const fileProblem = (f, pdfOnly) => (f && pdfOnly && !isPdfFile(f) ? `${f.name} is no PDF.`
  : f && f.size > MAX_MB * 1024 * 1024 ? `${f.name} is too large. Files can be up to ${MAX_MB} MB.` : null);

const FileDropZone = ({ file, onChange, pdfOnly = false }) => {
  const ref = useRef();
  return (
    <Box
      sx={{
        p: 2.5, border: '2px dashed', borderRadius: 2, textAlign: 'center',
        cursor: 'pointer', transition: 'all 0.15s',
        borderColor: file ? 'primary.main' : 'grey.300',
        bgcolor:     file ? 'primary.50'   : 'grey.50',
        '&:hover':   { borderColor: 'primary.main', bgcolor: 'primary.50' },
      }}
      onClick={() => ref.current?.click()}
    >
      {file ? (
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1 }}>
          <FileIcon color="primary" />
          <Typography variant="body2" color="primary.main" fontWeight={600} noWrap sx={{ maxWidth: 300 }}>
            {file.name}
          </Typography>
          <Chip
            label={file.size < 1024 * 1024
              ? `${(file.size / 1024).toFixed(0)} KB`
              : `${(file.size / 1024 / 1024).toFixed(1)} MB`}
            size="small"
          />
        </Box>
      ) : (
        <>
          <UploadIcon sx={{ fontSize: 32, color: 'grey.400', mb: 0.5 }} />
          <Typography variant="body2" color="text.secondary">
            {pdfOnly ? 'Click to select the PDF' : 'Click to select a file'}
          </Typography>
          <Typography variant="caption" color="text.disabled">
            {pdfOnly ? 'PDF' : 'PDF, Word, Excel, PowerPoint, PNG or JPG'}, up to {MAX_MB} MB
          </Typography>
        </>
      )}
      <input ref={ref} type="file" accept={pdfOnly ? '.pdf' : FILE_ACCEPT} hidden onChange={(e) => onChange(e.target.files[0])} />
    </Box>
  );
};

export default FileDropZone;
