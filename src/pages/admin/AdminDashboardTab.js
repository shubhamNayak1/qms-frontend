import React, { useEffect, useMemo, useState } from 'react';
import {
  Box, Card, CardContent, Typography, Table, TableBody, TableCell,
  TableHead, TableRow, Checkbox, Button, Alert, CircularProgress,
  Stack,
} from '@mui/material';
import { getAllRolesFlatApi } from '../../api/roleApi';
import {
  getDashboardTileMatrixApi, setDashboardTileHiddenApi,
} from '../../api/dashboardTileApi';

// Must match the `key` values set on each StatCard in DashboardPage.js.
// Adding a tile there means adding one row here; forgetting leaves the
// tile un-hideable, which is a safe default.
const TILE_CATALOGUE = [
  { key: 'totalUsers',        label: 'Total Users' },
  { key: 'openRecords',       label: 'Open Records' },
  { key: 'openCapas',         label: 'Open CAPAs' },
  { key: 'openIncidents',     label: 'Open Incidents' },
  { key: 'ecDue30d',          label: 'EC Due (30d)' },
  { key: 'documents',         label: 'Documents' },
  { key: 'pendingReview',     label: 'Pending Review' },
  { key: 'activePrograms',    label: 'Active Programs' },
  { key: 'complianceRate',    label: 'Compliance Rate' },
  { key: 'overallCompliance', label: 'Overall Compliance' },
  { key: 'totalActions',      label: 'Total Actions' },
  { key: 'failedLogins',      label: 'Failed Logins' },
];

const AdminDashboardTab = () => {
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

  if (loading) return (
    <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
      <CircularProgress />
    </Box>
  );

  return (
    <Box>
      <Card>
        <CardContent>
          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
            <Box>
              <Typography variant="h6">Dashboard tile visibility</Typography>
              <Typography variant="body2" color="text.secondary">
                Tick a cell to <strong>hide</strong> that tile from users carrying the role.
                A user sees a tile unless <em>every</em> one of their roles hides it.
              </Typography>
            </Box>
            {savedAt && (
              <Typography variant="caption" color="success.main">
                Saved {savedAt.toLocaleTimeString()}
              </Typography>
            )}
          </Stack>

          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small" sx={{ minWidth: 820 }}>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 600, minWidth: 200 }}>Tile</TableCell>
                  {roleNames.map((name) => (
                    <TableCell key={name} align="center" sx={{ fontWeight: 600, fontSize: 11, whiteSpace: 'nowrap' }}>
                      {name.replace(/_/g, ' ')}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {TILE_CATALOGUE.map((tile) => (
                  <TableRow key={tile.key} hover>
                    <TableCell>{tile.label}</TableCell>
                    {roleNames.map((name) => (
                      <TableCell key={name} align="center">
                        <Checkbox
                          size="small"
                          disabled={savingRole === name}
                          checked={isHidden(name, tile.key)}
                          onChange={() => toggle(name, tile.key)}
                        />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>

          <Button variant="outlined" sx={{ mt: 2 }} onClick={() => window.location.reload()}>
            Reload
          </Button>
        </CardContent>
      </Card>
    </Box>
  );
};

export default AdminDashboardTab;
