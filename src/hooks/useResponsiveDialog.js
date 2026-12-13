import { useTheme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';

/**
 * Phase 4 Stage 12 — responsive-dialog helper.
 *
 * Returns props to spread on a MUI `<Dialog>` so it becomes fullscreen on
 * narrow viewports (default breakpoint `sm` = 600 px). This keeps every
 * drawer-style dialog usable on a 375 px phone browser without changing
 * the dialog's layout on desktop.
 *
 *     const dlg = useResponsiveDialog();
 *     return <Dialog open={open} onClose={close} maxWidth="sm" fullWidth {...dlg}>…</Dialog>;
 *
 * `fullWidth` + `maxWidth` are preserved — MUI ignores them when
 * `fullScreen` is true, so no explicit toggling is needed.
 */
const useResponsiveDialog = (breakpoint = 'sm') => {
  const theme = useTheme();
  const isNarrow = useMediaQuery(theme.breakpoints.down(breakpoint));
  return { fullScreen: isNarrow };
};

export default useResponsiveDialog;
