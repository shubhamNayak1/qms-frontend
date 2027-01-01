import React, { useEffect, useState } from 'react';
import { Accordion, AccordionDetails, AccordionSummary, Box, Typography } from '@mui/material';
import { ExpandMore as ExpandMoreIcon } from '@mui/icons-material';
import { getRecordSignaturesApi } from '../../api/qmsCommonApi';
import { formatDateTime } from '../../utils/helpers';
import { STATUS_LABELS } from './qmsConstants';

const MEANINGS = { AUTHORSHIP: 'Author', REVIEW: 'Review', APPROVAL: 'Approval', REJECTION: 'Rejection', VERIFICATION: 'Verification', RESPONSIBILITY: 'Responsibility', REOPEN: 'Reopening' };

/** Who signed the record, when and what the signature means. */
const RecordSignatures = ({ slug, recordId, status }) => {
  const [rows, setRows] = useState([]);
  useEffect(() => {
    getRecordSignaturesApi(slug, recordId).then((r) => setRows(r.data?.data || [])).catch(() => setRows([]));
  }, [slug, recordId, status]);
  if (!rows.length) return null;
  return (
    <Accordion disableGutters elevation={0} sx={{ '&:before': { display: 'none' }, border: '1px solid', borderColor: 'divider', borderRadius: 1.5, mb: 1.5 }}>
      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
        <Typography variant="body2" fontWeight={700}>Signatures ({rows.length})</Typography>
      </AccordionSummary>
      <AccordionDetails sx={{ pt: 0 }}>
        {rows.map((s) => (
          <Box key={s.id} sx={{ py: 1, borderBottom: '1px solid', borderColor: 'divider', '&:last-child': { borderBottom: 0 } }}>
            <Typography variant="body2"><strong>{s.userFullName || s.userName}</strong> ({s.userName})</Typography>
            <Typography variant="caption" color="text.secondary">
              {MEANINGS[s.meaning] || s.meaning} · moved to {STATUS_LABELS[s.targetStatus] || s.targetStatus} · {formatDateTime(s.signedAt)}
            </Typography>
          </Box>
        ))}
      </AccordionDetails>
    </Accordion>
  );
};

export default RecordSignatures;
