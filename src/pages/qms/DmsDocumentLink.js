import React, { useState } from 'react';
import { Chip, Tooltip } from '@mui/material';
import { Download as DownloadIcon } from '@mui/icons-material';
import { downloadDocumentApi, saveDocumentDownload } from '../../api/dmsApi';
import { blobErrorMessage, downloadFileName } from '../../utils/helpers';
import { useAuth } from '../../store/AuthContext';

/** A DMS document linked from a QMS record. Click to download it, under the DMS access rules. */
const DmsDocumentLink = ({ id, number, version, title }) => {
  const { hasProduct } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const open = async () => {
    setBusy(true); setError(null);
    try {
      const res = await downloadDocumentApi(id);
      saveDocumentDownload(res, downloadFileName(res) || `${number}-v${version || '1'}.pdf`);
    } catch (err) {
      setError(await blobErrorMessage(err, 'Download failed.'));
    } finally {
      setBusy(false);
    }
  };

  if (!hasProduct('DMS')) return <Chip component="span" size="small" variant="outlined" label={`${number} v${version || '?'}`} />;
  return (
    <Tooltip title={error || `Download ${title || number}`}>
      <Chip component="span" size="small" variant="outlined" clickable disabled={busy} onClick={open}
            color={error ? 'error' : 'primary'} icon={<DownloadIcon fontSize="small" />}
            label={error || `${number} v${version || '?'}`} />
    </Tooltip>
  );
};

export default DmsDocumentLink;
