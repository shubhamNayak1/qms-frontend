import React, { lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, ButtonBase, Card, Typography } from '@mui/material';
import Loader from '../../components/Loader';
import { useAuth } from '../../store/AuthContext';

/** Everything an admin sets up for DMS. `old` is the ?tab= each part had before they were put together. */
const DOC_SECTIONS = [
  { key: 'types', old: 'doc-types', label: 'Types', hint: 'Steps, details, review dates', perm: 'DMS_SETTINGS',
    Component: lazy(() => import('./AdminDocTypesTab')) },
  { key: 'numbering', old: 'doc-numbers', label: 'Numbering', hint: 'How numbers are built', perm: 'DMS_NUMBERING',
    Component: lazy(() => import('./AdminDocNumberTab')) },
  { key: 'templates', old: 'doc-templates', label: 'Word and Excel templates', hint: 'Files new documents start from', perm: 'DMS_SETTINGS',
    Component: lazy(() => import('./AdminDocTemplatesTab')) },
  { key: 'settings', old: 'doc-settings', label: 'Downloads, copies and stamps', hint: 'Logo, stamp, watermark, who may download', perm: 'DMS_SETTINGS',
    Component: lazy(() => import('./AdminDocSettingsTab')) },
];

const AdminDocumentsTab = () => {
  const { hasAnyPermission, hasRole, isSuperAdmin } = useAuth();
  const [params, setParams] = useSearchParams();
  const sections = DOC_SECTIONS.filter((s) => isSuperAdmin || hasRole('ADMIN') || hasAnyPermission([s.perm]));
  const active = sections.find((s) => s.key === params.get('section') || s.old === params.get('tab')) || sections[0];
  if (!active) return null;

  const open = (key) => {
    const sp = new URLSearchParams(params);
    sp.set('tab', 'documents');
    sp.set('section', key);
    setParams(sp, { replace: true });
  };

  return (
    <Box>
      <Card sx={{ p: 1, mb: 2.5 }}>
        <Typography variant="overline" color="text.secondary" sx={{ px: 1.25, display: 'block' }}>Set up</Typography>
        <Box role="tablist" aria-label="Document settings"
             sx={{ display: 'grid', gap: 0.5, gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))' }}>
          {sections.map((s) => {
            const sel = s.key === active.key;
            return (
              <ButtonBase key={s.key} role="tab" aria-selected={sel} onClick={() => open(s.key)}
                          sx={{ textAlign: 'left', justifyContent: 'flex-start', borderRadius: 1.5, px: 1.25, py: 0.9,
                                border: '1px solid', borderColor: sel ? 'primary.main' : 'transparent',
                                bgcolor: sel ? 'rgba(46,95,184,.06)' : 'transparent', '&:hover': { bgcolor: sel ? 'rgba(46,95,184,.08)' : 'action.hover' } }}>
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="body2" fontWeight={sel ? 700 : 600}>{s.label}</Typography>
                  <Typography variant="caption" color="text.secondary" component="div">{s.hint}</Typography>
                </Box>
              </ButtonBase>
            );
          })}
        </Box>
      </Card>
      <Suspense fallback={<Loader />}><active.Component /></Suspense>
    </Box>
  );
};

export default AdminDocumentsTab;
