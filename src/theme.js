import { createTheme } from '@mui/material/styles';

/*
 * Design tokens — the single source of truth for brand colour, spacing,
 * radius and typography across the app. Change a token here and every
 * MUI component inherits it; no component-level colour overrides.
 * Exported so non-MUI code (charts, raw <div>s) can import a token
 * instead of hard-coding a hex value.
 *
 * Inter is loaded locally via @fontsource/inter (see src/index.css), so
 * the app loads with no call to fonts.googleapis.com.
 */
export const tokens = {
  color: {
    // Brand
    brand:         '#1565C0',
    brandLight:    '#1976D2',
    brandDark:     '#0D47A1',
    accent:        '#00897B',
    // Surfaces
    bgApp:         '#F5F6FA',
    bgSurface:     '#FFFFFF',
    bgSubtle:      '#F8FAFC',
    // Text
    textPrimary:   '#1A1A2E',
    textSecondary: '#4B5563', // 75% opacity target — darker than MUI default
    textDisabled:  '#9CA3AF',
    // Table
    tableHeadBg:   '#F8FAFC',
    tableZebraBg:  '#FAFBFC',
    // Focus
    focusRing:     '#1565C0',
    // Dividers / borders
    divider:       '#E5E7EB',
    border:        '#D1D5DB',
  },
  // Semantic palette — used by StatusChip, Alert, feedback surfaces.
  // Never pick a semantic color inline; always go through this map so
  // "approved" means one thing everywhere.
  status: {
    draft:    { bg: '#F3F4F6', fg: '#374151', label: 'Draft' },
    progress: { bg: '#DBEAFE', fg: '#1E40AF', label: 'In Progress' },
    pending:  { bg: '#FEF3C7', fg: '#92400E', label: 'Pending' },
    approved: { bg: '#D1FAE5', fg: '#065F46', label: 'Approved' },
    rejected: { bg: '#FEE2E2', fg: '#991B1B', label: 'Rejected' },
    overdue:  { bg: '#FFFFFF', fg: '#991B1B', label: 'Overdue', border: '#F87171' },
  },
  radius: {
    control: 6,  // buttons
    surface: 8,  // cards / dialogs
    chip:    4,  // status chips — pharma-serious, not pill-shaped
  },
  space: {
    // 4-px grid: 4 / 8 / 12 / 16 / 24 / 32 / 48
    xxs: 4, xs: 8, sm: 12, md: 16, lg: 24, xl: 32, xxl: 48,
    cardPadding: 16, // CardContent all-round
    cellPadding: 8,  // DataTable cells
    rowHeight:   36, // Dense table row
  },
  font: {
    family:     '"Inter", "Roboto", "Helvetica", "Arial", sans-serif',
    familyMono: '"JetBrains Mono", "Fira Code", "SF Mono", Menlo, Consolas, monospace',
    weightReg:  400,
    weightMed:  500,
    weightSemi: 600,
    weightBold: 700,
    // Size scale — matches MUI defaults but named so we can refer to them
    size: { xs: 11, sm: 12, body: 13, md: 14, lg: 16, xl: 20, xxl: 24 },
  },
  motion: {
    fast: '120ms', // hover
    base: '200ms', // transitions
    slow: '320ms', // drawers / dialogs
  },
};

const theme = createTheme({
  palette: {
    primary: {
      main:  tokens.color.brand,
      light: tokens.color.brandLight,
      dark:  tokens.color.brandDark,
    },
    secondary: { main: tokens.color.accent },
    background: {
      default: tokens.color.bgApp,
      paper:   tokens.color.bgSurface,
    },
    text: {
      primary:   tokens.color.textPrimary,
      secondary: tokens.color.textSecondary,
      disabled:  tokens.color.textDisabled,
    },
    divider: tokens.color.divider,
  },
  typography: {
    fontFamily: tokens.font.family,
    fontSize:   tokens.font.size.md,
    h4:        { fontWeight: tokens.font.weightBold, fontSize: 24 },
    h5:        { fontWeight: tokens.font.weightSemi, fontSize: 20 },
    h6:        { fontWeight: tokens.font.weightSemi, fontSize: 16 },
    subtitle1: { fontWeight: tokens.font.weightMed  },
    body1:     { fontSize: tokens.font.size.md },
    body2:     { fontSize: tokens.font.size.body },
    caption:   { fontSize: tokens.font.size.sm },
  },
  shape: {
    borderRadius: tokens.radius.surface,
  },
  components: {
    MuiCard: {
      styleOverrides: {
        root: {
          boxShadow: '0 1px 3px rgba(0,0,0,0.08), 0 1px 2px rgba(0,0,0,0.06)',
          borderRadius: tokens.radius.surface,
        },
      },
    },
    MuiCardContent: {
      // MUI's default CardContent padding is 16px with a 24px bottom pad on
      // the last child; the resulting 24px feel across the app wasted screen
      // real estate on dashboards. 16px all round tightens dashboard tiles
      // and side-panel cards while still staying above the 8px grid tick.
      styleOverrides: {
        root: {
          padding: tokens.space.cardPadding,
          '&:last-child': { paddingBottom: tokens.space.cardPadding },
        },
      },
    },
    MuiTableHead: {
      styleOverrides: {
        root: {
          '& .MuiTableCell-root': {
            fontWeight: tokens.font.weightSemi,
            backgroundColor: tokens.color.tableHeadBg,
            color: '#374151',
          },
        },
      },
    },
    MuiTableRow: {
      // Zebra stripes on data rows so a line's left-right scan stays glued.
      // Skips header rows (nth-of-type doesn't apply to thead children in the
      // same tbody counter) and skips selected / hover rows which MUI styles
      // separately so our stripe never fights those states.
      styleOverrides: {
        root: {
          '&.MuiTableRow-root:nth-of-type(even):not(.MuiTableRow-head):not(.Mui-selected):not(:hover)': {
            backgroundColor: tokens.color.tableZebraBg,
          },
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: { fontWeight: 500 },
      },
    },
    // Phase 4 Stage 12 — responsive-web sweep.
    // Below sm (600 px) touch targets go up to the WCAG 2.2 AA minimum of
    // 44 × 44 px. Dialogs pick up narrower content padding so a 375 px
    // phone browser doesn't squeeze form fields.
    MuiIconButton: {
      styleOverrides: {
        root: ({ theme: t }) => ({
          [t.breakpoints.down('sm')]: {
            minWidth: 44,
            minHeight: 44,
          },
        }),
      },
    },
    MuiButton: {
      styleOverrides: {
        root: ({ theme: t }) => ({
          textTransform: 'none',
          fontWeight: tokens.font.weightSemi,
          borderRadius: tokens.radius.control,
          [t.breakpoints.down('sm')]: {
            minHeight: 44,
          },
        }),
      },
    },
    MuiTab: {
      styleOverrides: {
        root: ({ theme: t }) => ({
          [t.breakpoints.down('sm')]: {
            minHeight: 48,
          },
        }),
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: ({ theme: t }) => ({
          [t.breakpoints.down('sm')]: {
            margin: 0,
          },
        }),
      },
    },
    MuiDialogContent: {
      styleOverrides: {
        root: ({ theme: t }) => ({
          [t.breakpoints.down('sm')]: {
            paddingLeft: t.spacing(2),
            paddingRight: t.spacing(2),
          },
        }),
      },
    },
  },
});

export default theme;
