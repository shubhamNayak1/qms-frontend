import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Alert, Box, ButtonBase, Card, CircularProgress, Typography } from '@mui/material';
import { ChevronRight as OpenIcon } from '@mui/icons-material';
import { getPlaceByCodeApi } from '../../api/dmsApi';
import { PLACE_KINDS } from './PlacesPanel';
import { categoryLabel, useDocTypes } from './docTypes';
import { fmtDocDate } from './DmsViews';

/** Opened by scanning the QR code on a room, line or machine. */
const PlacePage = () => {
  useDocTypes();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [place, setPlace] = useState(null);
  const [error, setError] = useState(null);
  const code = params.get('p') || '';
  useEffect(() => {
    setPlace(null); setError(null);
    getPlaceByCodeApi(code).then(({ data }) => setPlace(data.data)).catch((err) => setError(err.response?.data?.message || 'This code could not be checked.'));
  }, [code]);
  if (error) return <Alert severity="error" sx={{ maxWidth: 560, mx: 'auto', mt: 4 }}>{error}</Alert>;
  if (!place) return <Box sx={{ textAlign: 'center', mt: 8 }}><CircularProgress /></Box>;
  return (
    <Card sx={{ maxWidth: 560, mx: 'auto', mt: { xs: 1, sm: 4 } }}>
      <Box sx={{ p: 3 }}>
        <Typography variant="h5" fontWeight={800}>{place.name}</Typography>
        <Typography color="text.secondary">{PLACE_KINDS[place.kind]}{place.department ? ` · ${place.department}` : ''}</Typography>
      </Box>
      {!place.documents.length && <Typography sx={{ px: 3, pb: 3 }} color="text.secondary">No documents are listed for this place.</Typography>}
      {place.documents.map((d) => (
        <ButtonBase key={d.docNumber} disabled={!d.id} onClick={() => navigate(`/dms?doc=${d.id}`)}
                    sx={{ width: '100%', textAlign: 'left', px: 3, py: 2, gap: 1, borderTop: '1px solid', borderColor: 'divider' }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography fontWeight={600}>{d.title || (d.state === 'PROTECTED' ? 'Protected document' : d.docNumber)}</Typography>
            <Typography variant="body2" color={d.state === 'NONE' ? 'error' : 'text.secondary'}>
              {d.state === 'NONE' ? 'No longer in use. Do not work with old copies.'
                : `${d.docNumber} · v${d.version} · ${categoryLabel(d.category)} · since ${fmtDocDate(d.effectiveDate)}${d.state === 'PROTECTED' ? ' · you may not open it' : ''}`}
            </Typography>
          </Box>
          {d.id && <OpenIcon color="action" />}
        </ButtonBase>
      ))}
    </Card>
  );
};

export default PlacePage;
