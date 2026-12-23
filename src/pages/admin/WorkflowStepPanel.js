import React from 'react';
import {
  Alert, Box, Button, Chip, Divider, IconButton, MenuItem, Paper, Stack, Switch, TextField, Tooltip, Typography,
} from '@mui/material';
import { AddCircleOutline as AddIcon, EditOutlined as EditIcon } from '@mui/icons-material';
import { stepName } from './WorkflowFlowChart';

const KIND = {
  FORWARD: ['Main route', 'success'], OPTION: ['Other way on', 'info'], BACK: ['Send back', 'warning'],
  REJECT: ['Reject', 'error'], CANCEL: ['Cancel', 'default'],
};

const fieldState = (f) => (!f.visible ? 'Hidden' : f.required ? 'Required' : f.locked ? 'Shown' : 'Optional');

/** Everything about one step: who acts, its buttons and its form. Editable in a draft. */
const WorkflowStepPanel = ({ stage, who, editable, busy, nextOptions, onNext, onToggle, onEdit, onAdd, onField }) => {
  const next = stage.moves.find((m) => m.kind === 'FORWARD');
  const onCount = stage.moves.filter((m) => !m.disabled).length;
  return (
    <Paper variant="outlined" sx={{ p: 2.5 }}>
      <Typography variant="h6" fontWeight={700}>{stepName(stage.status)}</Typography>
      <Typography variant="body2" color="text.secondary">Done by: {who}</Typography>

      {editable && stage.moves.length > 0 && stage.status !== 'CLOSED' && (
        <TextField select fullWidth size="small" label="Next step" sx={{ mt: 2 }} disabled={busy}
                   value={next?.toStatus || ''} onChange={(e) => onNext(e.target.value)}
                   helperText="Where Approve / Forward sends the record.">
          {nextOptions.map((s) => <MenuItem key={s} value={s}>{stepName(s)}</MenuItem>)}
        </TextField>
      )}

      <Divider sx={{ my: 2 }} />
      <Stack direction="row" alignItems="center" sx={{ mb: 1 }}>
        <Typography variant="subtitle2" sx={{ flex: 1 }}>Buttons</Typography>
        {editable && <Button size="small" startIcon={<AddIcon />} onClick={onAdd} disabled={busy}>Add button</Button>}
      </Stack>
      {stage.moves.length === 0 && (
        <Typography variant="body2" color="text.secondary">This is the end of the workflow.</Typography>
      )}
      <Stack spacing={1}>
        {stage.moves.map((m) => (
          <Stack key={m.id || m.toStatus} direction="row" alignItems="center" spacing={1} sx={{ opacity: m.disabled ? 0.6 : 1 }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="body2" fontWeight={600}>{m.actionLabel}</Typography>
              <Typography variant="caption" color="text.secondary">
                Goes to {stepName(m.toStatus)}{m.performedBy ? ` · ${m.performedBy}` : ''}{m.roleGate ? ` + role ${m.roleGate}` : ''}
              </Typography>
            </Box>
            <Chip size="small" variant="outlined" color={m.disabled ? 'default' : KIND[m.kind][1]} label={m.disabled ? 'Off' : KIND[m.kind][0]} />
            {editable && (
              <>
                <Tooltip title="Edit button">
                  <span>
                    <IconButton size="small" disabled={busy} onClick={() => onEdit(m)} aria-label={`Edit button ${m.actionLabel}`}>
                      <EditIcon fontSize="small" />
                    </IconButton>
                  </span>
                </Tooltip>
                <Tooltip title={!m.disabled && onCount === 1 ? 'A step needs at least one button' : m.disabled ? 'Turn on' : 'Turn off'}>
                  <span>
                    <Switch size="small" checked={!m.disabled} disabled={busy || (!m.disabled && onCount === 1)}
                            onChange={() => onToggle(m)} inputProps={{ 'aria-label': `Use button ${m.actionLabel}` }} />
                  </span>
                </Tooltip>
              </>
            )}
          </Stack>
        ))}
      </Stack>

      <Divider sx={{ my: 2 }} />
      <Typography variant="subtitle2" sx={{ mb: 1 }}>Form fields</Typography>
      {stage.fields.length === 0 && (
        <Typography variant="body2" color="text.secondary">
          This step has no form fields of its own. The person acting only writes a remark.
        </Typography>
      )}
      {editable && stage.fields.length > 0 && stage.fields.every((f) => f.locked) && (
        <Alert severity="info" sx={{ mb: 1 }}>The fields on this step cannot be changed.</Alert>
      )}
      {stage.fields.map((f) => {
        const parent = f.dependsOn && stage.fields.find((p) => p.key === f.dependsOn);
        const parentHidden = parent && !parent.visible;
        return (
          <Stack key={f.key} direction="row" alignItems="center" spacing={1}
                 sx={{ py: 0.75, borderBottom: 1, borderColor: 'divider', '&:last-of-type': { borderBottom: 0 } }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="body2" color={f.visible ? 'text.primary' : 'text.disabled'}>{f.label}</Typography>
              {parent && (
                <Typography variant="caption" color="text.secondary">Shown when “{parent.label}” is on</Typography>
              )}
            </Box>
            {!editable || f.locked ? (
              <Chip size="small" variant="outlined" color={f.required && f.visible ? 'primary' : 'default'}
                    label={f.locked && f.required && f.visible ? 'Mandatory' : fieldState(f)} />
            ) : (
              <TextField select size="small" value={fieldState(f)} disabled={busy || parentHidden} sx={{ width: 130 }}
                         inputProps={{ 'aria-label': `${f.label} setting` }}
                         onChange={(e) => onField(f, e.target.value)}>
                <MenuItem value="Optional">Optional</MenuItem>
                {f.canRequire && <MenuItem value="Required">Required</MenuItem>}
                <MenuItem value="Hidden">Hidden</MenuItem>
              </TextField>
            )}
          </Stack>
        );
      })}
    </Paper>
  );
};

export default WorkflowStepPanel;
