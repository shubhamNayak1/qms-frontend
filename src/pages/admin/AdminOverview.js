import React, { useEffect, useState } from 'react';
import { Box, Button, ButtonBase, Card, Chip, Typography } from '@mui/material';
import {
  ErrorOutline as WarnIcon, CheckCircleOutline as OkIcon, ArrowForward as GoIcon, InfoOutlined as InfoIcon,
} from '@mui/icons-material';
import { Kpi, KpiSkeleton, RowsSkeleton, UI } from '../../components/ui';
import { getAllUsersApi } from '../../api/userApi';
import { getLicenseStatsApi } from '../../api/licenseApi';
import { listDepartmentsApi } from '../../api/orgApi';
import { getAllRolesFlatApi } from '../../api/roleApi';
import { getActivePolicyApi } from '../../api/passwordPolicyApi';
import { getSmtpConfigApi } from '../../api/smtpConfigApi';
import { listCyclesApi } from '../../api/accessReviewApi';
import { listDsarApi, listRetentionPoliciesApi } from '../../api/complianceApi';
import { listWorkflowsApi } from '../../api/workflowDesignerApi';
import { listUserGroupsApi } from '../../api/userGroupApi';
import { getVendorAccessApi } from '../../api/vendorAccessApi';
import { useAuth } from '../../store/AuthContext';

/*
 * Admin home: what the Admin area is for, what needs attention right now,
 * and one card per section that says in plain words what it controls, with
 * a live status line. Each call is optional: a section the person cannot
 * see simply has no status.
 */

const safe = (p) => p.then((r) => r?.data?.data ?? r?.data ?? null).catch(() => undefined);
const days = (iso) => (iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 864e5) : null);

const loadAll = async (keys) => {
  const want = (k) => keys.has(k);
  const [users, licences, depts, roles, policy, smtp, cycles, dsar, retention, workflows, groups, support] = await Promise.all([
    want('user') ? getAllUsersApi().catch(() => undefined) : undefined,
    want('licence') ? safe(getLicenseStatsApi()) : undefined,
    want('department') ? safe(listDepartmentsApi()) : undefined,
    want('role') ? safe(getAllRolesFlatApi()) : undefined,
    want('policy') ? safe(getActivePolicyApi()) : undefined,
    want('smtp') ? safe(getSmtpConfigApi()) : undefined,
    want('access-review') ? safe(listCyclesApi()) : undefined,
    want('dsar') ? safe(listDsarApi()) : undefined,
    want('retention') ? safe(listRetentionPoliciesApi()) : undefined,
    want('workflow') ? safe(listWorkflowsApi()) : undefined,
    want('groups') ? safe(listUserGroupsApi()) : undefined,
    want('support') ? safe(getVendorAccessApi()) : undefined,
  ]);
  return { users, licences, depts, roles, policy, smtp, cycles, dsar, retention, workflows, groups, support };
};

const list = (x) => (Array.isArray(x) ? x : Array.isArray(x?.content) ? x.content : null);

/** One line of status per section, from whatever loaded. */
const statusFor = (key, d) => {
  const users = list(d.users);
  const depts = list(d.depts);
  switch (key) {
    case 'user': {
      if (!users) return null;
      const active = users.filter((u) => u.isActive !== false && !u.disabled).length;
      return `${active} active of ${users.length} accounts`;
    }
    case 'department': return depts ? `${depts.length} departments · ${depts.filter((x) => !x.hodUserId).length} without a head` : null;
    case 'licence': return d.licences ? `${d.licences.assigned} of ${d.licences.total} seats in use` : null;
    case 'role': return list(d.roles) ? `${list(d.roles).length} roles` : null;
    case 'groups': return list(d.groups) ? `${list(d.groups).length} active groups` : null;
    case 'policy': return d.policy === undefined ? null
      : d.policy ? `Passwords: ${d.policy.passwordLengthMin}+ characters, changed every ${d.policy.validPeriod || '—'} days` : 'No password policy set';
    case 'smtp': return d.smtp === undefined ? null : d.smtp?.host ? `Sending from ${d.smtp.fromAddress || d.smtp.host}` : 'Not set up: no emails are sent';
    case 'access-review': {
      const c = list(d.cycles); if (!c) return null;
      const open = c.filter((x) => x.status === 'OPEN').length;
      return c.length ? `${open} review${open === 1 ? '' : 's'} open · ${c.length} in total` : 'No reviews run yet';
    }
    case 'dsar': {
      const r = list(d.dsar); if (!r) return null;
      const open = r.filter((x) => !['CLOSED', 'FULFILLED', 'REJECTED', 'COMPLETED'].includes(x.status)).length;
      return r.length ? `${open} open request${open === 1 ? '' : 's'}` : 'No requests received';
    }
    case 'retention': return list(d.retention) ? `${list(d.retention).length} retention rules` : null;
    case 'workflow': {
      const w = list(d.workflows); if (!w) return null;
      return w.length ? `${w.filter((x) => x.isActive || x.status === 'ACTIVE').length} custom workflows active` : 'Using the built-in workflows';
    }
    case 'support': return d.support ? `Access is ${d.support.enabled ? 'on' : 'off'}` : null;
    case 'version': return d.products.join(', ');
    default: return null;
  }
};

/** Things an administrator should look at, most important first. */
const attentionItems = (d) => {
  const out = [];
  const users = list(d.users);
  if (users) {
    const locked = users.filter((u) => u.lockedUntil && new Date(u.lockedUntil) > new Date());
    if (locked.length) out.push({ tone: 'critical', key: 'user', text: `${locked.length} account${locked.length > 1 ? 's are' : ' is'} locked after failed sign-ins`, action: 'Review users' });
    const never = users.filter((u) => u.isActive !== false && !u.lastLoginAt);
    if (never.length) out.push({ tone: 'warning', key: 'user', text: `${never.length} active account${never.length > 1 ? 's have' : ' has'} never been used: ${never.slice(0, 3).map((u) => u.fullName || u.username).join(', ')}${never.length > 3 ? '…' : ''}`, action: 'Review users' });
    const noLicence = users.filter((u) => u.isActive !== false && u.hasActiveLicense === false);
    if (noLicence.length) out.push({ tone: 'warning', key: 'licence', text: `${noLicence.length} active user${noLicence.length > 1 ? 's have' : ' has'} no licence and cannot work in the modules`, action: 'Assign licences' });
    const stale = users.filter((u) => u.isActive !== false && (days(u.passwordChangedAt || u.createdAt) ?? 0) > (d.policy?.validPeriod || 90));
    if (stale.length) out.push({ tone: 'warning', key: 'user', text: `${stale.length} password${stale.length > 1 ? 's are' : ' is'} older than the policy allows`, action: 'Review users' });
  }
  const depts = list(d.depts);
  if (depts) {
    const noHod = depts.filter((x) => x.isActive !== false && !x.hodUserId);
    if (noHod.length) out.push({ tone: 'warning', key: 'department', text: `${noHod.map((x) => x.name).join(', ')} ${noHod.length > 1 ? 'have' : 'has'} no head of department: their approvals have no one to go to`, action: 'Set a head' });
  }
  if (d.licences && d.licences.total && d.licences.available / d.licences.total < 0.1) {
    out.push({ tone: 'warning', key: 'licence', text: `Only ${d.licences.available} licence seat${d.licences.available === 1 ? '' : 's'} left`, action: 'View licences' });
  }
  if (d.policy === null) out.push({ tone: 'critical', key: 'policy', text: 'There is no active password policy', action: 'Set a policy' });
  if (d.smtp !== undefined && !d.smtp?.host) out.push({ tone: 'warning', key: 'smtp', text: 'Email is not set up, so nobody receives notifications, reminders or password resets', action: 'Set up email' });
  const dsarOpen = (list(d.dsar) || []).filter((x) => !['CLOSED', 'FULFILLED', 'REJECTED', 'COMPLETED'].includes(x.status));
  if (dsarOpen.length) out.push({ tone: 'critical', key: 'dsar', text: `${dsarOpen.length} data request${dsarOpen.length > 1 ? 's are' : ' is'} waiting for a response`, action: 'Open requests' });
  const cycles = list(d.cycles);
  if (cycles && cycles.length === 0) out.push({ tone: 'info', key: 'access-review', text: 'No access review has been run yet. Auditors usually expect one at least once a year', action: 'Start a review' });
  return out;
};

const TONE = {
  critical: { fg: UI.critical, bg: UI.criticalBg, icon: <WarnIcon /> },
  warning: { fg: UI.warning, bg: '#FFFBEB', icon: <WarnIcon /> },
  info: { fg: '#1D4ED8', bg: '#EFF6FF', icon: <InfoIcon /> },
};

const AdminOverview = ({ groups, onOpen }) => {
  const { products } = useAuth();
  const [data, setData] = useState(null);
  const keys = new Set(groups.flatMap((g) => g.items.map((t) => t.key)));
  const keySig = [...keys].sort().join(',');

  useEffect(() => {
    let alive = true;
    loadAll(new Set(keySig.split(','))).then((d) => { if (alive) setData(d); });
    return () => { alive = false; };
  }, [keySig]);

  const users = data ? list(data.users) : null;
  const attention = data ? attentionItems(data) : [];
  const kpis = data ? [
    users && { key: 'u', label: 'Active users', value: users.filter((u) => u.isActive !== false && !u.disabled).length,
               note: `${users.length} accounts in total`, onClick: () => onOpen('user') },
    data.licences && { key: 'l', label: 'Licences in use', value: `${data.licences.assigned}/${data.licences.total}`,
                       note: `${data.licences.available} free`, onClick: () => onOpen('licence') },
    list(data.depts) && { key: 'd', label: 'Departments', value: list(data.depts).length,
                          note: `${list(data.depts).filter((x) => !x.hodUserId).length} without a head`, onClick: () => onOpen('department') },
    list(data.roles) && { key: 'r', label: 'Roles', value: list(data.roles).length, note: 'who can do what', onClick: () => onOpen('role') },
  ].filter(Boolean) : [];

  return (
    <Box>
      {/* Health numbers + needs attention */}
      <Box sx={{ display: 'grid', gap: 2.5, mb: 3, gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 5fr) minmax(0, 7fr)' } }}>
        <Card sx={{ p: 0.75 }}>
          <Typography variant="h6" sx={{ px: 1.75, pt: 1.5 }}>At a glance</Typography>
          <Box sx={{ display: 'grid', gap: 0.5, gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
            {!data ? [0, 1, 2, 3].map((i) => <KpiSkeleton key={i} />)
              : kpis.map(({ key, ...k }) => <Kpi key={key} {...k} />)}
          </Box>
        </Card>
        <Card sx={{ p: 2.25 }}>
          <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1, mb: 1.25 }}>
            <Typography variant="h6">Needs attention</Typography>
            {data && <Typography variant="caption" color="text.secondary">
              {attention.length ? `${attention.length} item${attention.length > 1 ? 's' : ''}` : 'nothing right now'}
            </Typography>}
          </Box>
          {!data && <RowsSkeleton rows={3} />}
          {data && attention.length === 0 && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, color: UI.good, py: 2 }}>
              <OkIcon /><Typography variant="body2" fontWeight={600}>Everything looks in order.</Typography>
            </Box>
          )}
          {attention.slice(0, 6).map((a, i) => {
            const t = TONE[a.tone];
            return (
              <Box key={i} sx={{ display: 'flex', alignItems: 'center', gap: 1.25, p: 1.1, mb: 0.75, borderRadius: 2, bgcolor: t.bg }}>
                <Box sx={{ color: t.fg, display: 'flex', '& svg': { fontSize: 20 } }}>{t.icon}</Box>
                <Typography variant="body2" sx={{ flex: 1, minWidth: 0 }}>{a.text}</Typography>
                <Button size="small" onClick={() => onOpen(a.key)} sx={{ flexShrink: 0, whiteSpace: 'nowrap' }}>{a.action}</Button>
              </Box>
            );
          })}
        </Card>
      </Box>

      {/* One card per section, grouped */}
      {groups.map((g) => (
        <Box key={g.key} sx={{ mb: 3 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
            <Box sx={{ color: 'primary.main', display: 'flex', '& svg': { fontSize: 20 } }}>{g.icon}</Box>
            <Typography variant="subtitle1" fontWeight={800}>{g.label}</Typography>
          </Box>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.25 }}>{g.blurb}</Typography>
          <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', xl: 'repeat(3, minmax(0, 1fr))' } }}>
            {g.items.map((t) => {
              const status = data ? statusFor(t.key, { ...data, products }) : null;
              const flagged = attention.some((a) => a.key === t.key && a.tone !== 'info');
              return (
                <ButtonBase key={t.key} onClick={() => onOpen(t.key)} sx={{ borderRadius: 3, textAlign: 'left', display: 'block' }}>
                  <Card sx={{ p: 2, height: '100%', display: 'flex', gap: 1.5, transition: 'box-shadow .15s, transform .15s',
                              '&:hover': { boxShadow: '0 6px 20px -8px rgba(16,24,40,.25)', transform: 'translateY(-1px)' } }}>
                    <Box sx={{ width: 40, height: 40, borderRadius: 2.5, flexShrink: 0, display: 'grid', placeItems: 'center',
                               bgcolor: '#EFF5FF', color: 'primary.main', '& svg': { fontSize: 22 } }}>{t.icon}</Box>
                    <Box sx={{ minWidth: 0, flex: 1 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                        <Typography variant="body1" fontWeight={700}>{t.label}</Typography>
                        {flagged && <Chip size="small" label="Check" sx={{ height: 18, fontSize: 10.5, fontWeight: 700, bgcolor: '#FFFBEB', color: UI.warning }} />}
                      </Box>
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>{t.explain || t.description}</Typography>
                      {status && <Typography variant="caption" fontWeight={600} sx={{ display: 'block', mt: 0.75, color: 'text.primary' }}>{status}</Typography>}
                    </Box>
                    <GoIcon sx={{ fontSize: 18, color: 'text.disabled', alignSelf: 'center' }} />
                  </Card>
                </ButtonBase>
              );
            })}
          </Box>
        </Box>
      ))}
    </Box>
  );
};

export default AdminOverview;
