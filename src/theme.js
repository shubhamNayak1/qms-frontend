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
    brand:         '#1565C0',
    brandLight:    '#1976D2',
    brandDark:     '#0D47A1',
    accent:        '#00897B',
    bgApp:         '#F5F6FA',
    bgSurface:     '#FFFFFF',
    textPrimary:   '#1A1A2E',
    textSecondary: '#6B7280',
    tableHeadBg:   '#F8FAFC',
    tableZebraBg:  '#FAFBFC',
    focusRing:     '#1565C0',
  },
  radius: {
    control: 6,  // buttons
    surface: 8,  // cards / dialogs
  },
  space: {
    cardPadding: 16, // CardContent all-round
    cellPadding: 8,  // DataTable cells
  },
  font: {
    family:     '"Inter", "Roboto", "Helvetica", "Arial", sans-serif',
    weightReg:  400,
    weightMed:  500,
    weightSemi: 600,
    weightBold: 700,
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
    },
  },
  typography: {
    fontFamily: tokens.font.family,
    h4:        { fontWeight: tokens.font.weightBold },
    h5:        { fontWeight: tokens.font.weightSemi },
    h6:        { fontWeight: tokens.font.weightSemi },
    subtitle1: { fontWeight: tokens.font.weightMed  },
  },
  shape: {
    borderRadius: tokens.radius.surface,
  },
  components: {
    MuiButton: {
      styleOverrides: {
        root: {
          textTransform: 'none',
          fontWeight: tokens.font.weightSemi,
          borderRadius: tokens.radius.control,
        },
      },
    },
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
  },
});

export default theme;
