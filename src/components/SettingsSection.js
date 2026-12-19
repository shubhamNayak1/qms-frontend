/*
 * Settings page building blocks (Admin redesign, 2026-12-19).
 *
 * A SettingsSection is a full-width card with a title, a short description
 * and an optional action; inside it, each SettingRow puts the setting's name
 * and help text on the left and its value or control on the right. This is
 * how a settings page should read, rather than as a lone form in a box,
 * which looks like a dialog.
 */
import React from 'react';
import { Box, Card, Typography } from '@mui/material';

export const SettingsSection = ({ icon, title, description, badge, action, children, footer }) => (
  <Card sx={{ mb: 2.5 }}>
    <Box sx={{ px: { xs: 2, sm: 3 }, py: 2.25, display: 'flex', gap: 1.5, alignItems: 'flex-start',
               borderBottom: children ? 1 : 0, borderColor: 'divider' }}>
      {icon && (
        <Box sx={{ width: 36, height: 36, borderRadius: 2, flexShrink: 0, display: 'grid', placeItems: 'center',
                   bgcolor: '#EFF5FF', color: 'primary.main', '& svg': { fontSize: 20 } }}>
          {icon}
        </Box>
      )}
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <Typography variant="h6" sx={{ lineHeight: 1.3 }}>{title}</Typography>
          {badge}
        </Box>
        {description && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>{description}</Typography>
        )}
      </Box>
      {action && <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexShrink: 0 }}>{action}</Box>}
    </Box>
    {children}
    {footer && (
      <Box sx={{ px: { xs: 2, sm: 3 }, py: 1.5, display: 'flex', justifyContent: 'flex-end', gap: 1, alignItems: 'center',
                 borderTop: 1, borderColor: 'divider', bgcolor: '#F7F9FC' }}>
        {footer}
      </Box>
    )}
  </Card>
);

export const SettingRow = ({ label, hint, children, alignTop }) => (
  <Box sx={{
    display: 'grid', gap: { xs: 1, md: 3 },
    gridTemplateColumns: { xs: '1fr', md: 'minmax(220px, 320px) 1fr' },
    alignItems: alignTop ? 'start' : 'center',
    px: { xs: 2, sm: 3 }, py: 2,
    '& + &': { borderTop: 1, borderColor: '#EEF0F4' },
  }}>
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="body2" fontWeight={600}>{label}</Typography>
      {hint && <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.25 }}>{hint}</Typography>}
    </Box>
    <Box sx={{ minWidth: 0 }}>{children}</Box>
  </Box>
);

/** Read-only value for a SettingRow. */
export const SettingValue = ({ children, muted }) => (
  <Typography variant="body2" sx={{ color: muted ? 'text.secondary' : 'text.primary', fontWeight: muted ? 400 : 500 }}>
    {children}
  </Typography>
);
