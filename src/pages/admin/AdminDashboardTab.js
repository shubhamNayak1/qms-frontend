import React, { useEffect, useMemo, useState } from 'react';
import {
  Box, Typography, Table, TableBody, TableCell,
  TableHead, TableRow, Checkbox, Alert,
} from '@mui/material';
import { Dashboard as TilesIcon, CheckCircle as SavedIcon } from '@mui/icons-material';
import { SettingsSection } from '../../components/SettingsSection';
import { getAllRolesFlatApi } from '../../api/roleApi';
import {
  getDashboardTileMatrixApi, setDashboardTileHiddenApi,
} from '../../api/dashboardTileApi';
import { useAuth } from '../../store/AuthContext';
import { TableSkeleton } from '../../components/ui';

// Must match the `key` values set on each StatCard in DashboardPage.js.
// Adding a tile there means adding one row here; forgetting leaves the
// tile un-hideable, which is a safe default.
const TILE_CATALOGUE = [
  { key: 'totalUsers',        label: 'Total Users' },
  { key: 'openRecords',       label: 'Open Records', product: 'QMS' },
  { key: 'openCapas',         label: 'Open CAPAs', product: 'QMS' },
  { key: 'openIncidents',     label: 'Open Incidents', product: 'QMS' },
  { key: 'ecDue30d',          label: 'EC Due (30d)', product: 'QMS' },
  { key: 'documents',         label: 'Documents', product: 'DMS' },
  { key: 'pendingReview',     label: 'Pending Review', product: 'DMS' },
  { key: 'activePrograms',    label: 'Active Programs', product: 'LMS' },
  { key: 'complianceRate',    label: 'Compliance Rate', product: 'LMS' },
  { key: 'overallCompliance', label: 'Overall Compliance', product: 'QMS' },
  { key: 'totalActions',      label: 'Total Actions' },
  { key: 'failedLogins',      label: 'Failed Logins' },
];

const AdminDashboardTab = () => {
  const { hasProduct } = useAuth();
  const [roles, setRoles] = useState([]);
  const [matrix, setMatrix] = useState({});
  const [loading, setLoading] = useState(true);
  const [savingRole, setSavingRole] = useState(null);
  const [error, setError] = useState(null);
  const [savedAt, setSavedAt] = useState(null);

  useEffect(() => {
    Promise.all([
      getAllRolesFlatApi().then((r) => r.data?.data || []).catch(() => []),
      getDashboardTileMatrixApi().then((r) => r.data?.data || {}).catch(() => ({})),
    ]).then(([rs, m]) => {
      setRoles(rs);
      setMatrix(m);
      setLoading(false);
    });
  }, []);

  const roleNames = useMemo(
    () => roles.map((r) => r.name).filter((n) => n && n !== 'SUPER_ADMIN'),
    [roles]
  );

  const isHidden = (roleName, tileKey) =>
    Array.isArray(matrix[roleName]) && matrix[roleName].includes(tileKey);

  const toggle = async (roleName, tileKey) => {
    setError(null);
    setSavingRole(roleName);
    const current = Array.isArray(matrix[roleName]) ? matrix[roleName] : [];
    const next = current.includes(tileKey)
      ? current.filter((k) => k !== tileKey)
      : [...current, tileKey];
    try {
      const res = await setDashboardTileHiddenApi(roleName, next);
      setMatrix((prev) => ({ ...prev, [roleName]: res.data?.data || next }));
      setSavedAt(new Date());
    } catch (e) {
      setError(e?.response?.data?.message || 'Failed to update.');
    } finally {
      setSavingRole(null);
    }
  };

  if (loading) return <TableSkeleton rows={12} cols={8} />;

  const shownCount = (tileKey) => roleNames.filter((n) => !isHidden(n, tileKey)).length;

  return (
    <Box>
      <SettingsSection
        icon={<TilesIcon />}
        title="Dashboard tiles"
        description={<>A tick means users with that role <strong>see</strong> the tile; untick to hide it.
          A user sees a tile if any one of their roles shows it. Super admins always see every tile.</>}
        action={savedAt && (
          <Typography variant="caption" sx={{ color: 'success.main', display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
            <SavedIcon sx={{ fontSize: 16 }} /> Saved {savedAt.toLocaleTimeString()}
          </Typography>
        )}
      >
        {error && <Alert severity="error" sx={{ mx: 3, mt: 2 }}>{error}</Alert>}
        <Box sx={{ overflowX: 'auto' }}>
          <Table size="small" sx={{ minWidth: 760 }}>
            <TableHead>
              <TableRow sx={{ '& th': { fontWeight: 700, color: 'text.secondary', fontSize: 11, textTransform: 'uppercase',
                                        letterSpacing: 0.4, bgcolor: '#F7F9FC', whiteSpace: 'nowrap' } }}>
                <TableCell sx={{ minWidth: 200, pl: 3 }}>Tile</TableCell>
                {roleNames.map((name) => (
                  <TableCell key={name} align="center">{name.replace(/_/g, ' ')}</TableCell>
                ))}
                <TableCell align="right" sx={{ pr: 3 }}>Shown to</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {TILE_CATALOGUE.filter((t) => hasProduct(t.product)).map((tile) => {
                const n = shownCount(tile.key);
                return (
                  <TableRow key={tile.key} hover>
                    <TableCell sx={{ pl: 3, fontWeight: 600 }}>{tile.label}</TableCell>
                    {roleNames.map((name) => (
                      <TableCell key={name} align="center" sx={{ py: 0.25 }}>
                        <Checkbox
                          size="small"
                          disabled={savingRole === name}
                          checked={!isHidden(name, tile.key)}
                          onChange={() => toggle(name, tile.key)}
                          inputProps={{ 'aria-label': `Show ${tile.label} to ${name.replace(/_/g, ' ')}` }}
                        />
                      </TableCell>
                    ))}
                    <TableCell align="right" sx={{ pr: 3, whiteSpace: 'nowrap' }}>
                      <Typography variant="caption" fontWeight={600}
                                  color={n === 0 ? 'error.main' : n === roleNames.length ? 'text.secondary' : 'text.primary'}>
                        {n === roleNames.length ? 'All roles' : n === 0 ? 'Hidden' : `${n} of ${roleNames.length}`}
                      </Typography>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Box>
      </SettingsSection>
    </Box>
  );
};

export default AdminDashboardTab;
