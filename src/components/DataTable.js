import React from 'react';
import {
  Table, TableBody, TableCell, TableContainer, TableHead,
  TableRow, TablePagination, Paper, Skeleton, Typography, Box,
} from '@mui/material';
import InboxIcon from '@mui/icons-material/Inbox';

const DataTable = ({
  columns = [],
  rows = [],
  loading = false,
  totalCount = 0,
  page = 0,
  rowsPerPage = 10,
  onPageChange,
  onRowsPerPageChange,
  onRowClick,
  emptyMessage = 'No records found.',
  emptyContent,          // optional node replacing the default empty message
  getRowSx,              // optional (row) => sx for per-row emphasis
}) => {
  // Cap skeleton rows at 5 — 10+ placeholder rows feel like a frozen page.
  const skeletonRows = Array.from({ length: Math.min(rowsPerPage, 5) });

  // Round-3 R1: table fits the viewport, no horizontal scroll on desktop.
  // Stage 12: on < sm viewports we DO allow horizontal scroll (dense data
  // tables can't collapse into a card list without losing columns). The
  // right-edge gradient is the "more →" affordance.
  return (
    <Paper elevation={0} sx={{ borderRadius: '14px', overflow: 'hidden', border: '1px solid #EEF0F4',
                               boxShadow: '0 1px 2px rgba(16,24,40,0.04), 0 4px 16px -6px rgba(16,24,40,0.08)' }}>
      <TableContainer
        sx={{
          overflowX: 'auto',
          WebkitOverflowScrolling: 'touch',
          // Right-edge fade so phones know the table scrolls horizontally.
          // Pure CSS — no JS listener.
          '@media (max-width:600px)': {
            background:
              'linear-gradient(to right, transparent 90%, rgba(0,0,0,0.04))',
            backgroundAttachment: 'local',
          },
        }}
      >
        <Table size="small" sx={{ tableLayout: 'auto' }}>
          <TableHead>
            <TableRow>
              {columns.map((col) => (
                <TableCell key={col.field} align={col.align || 'left'} sx={{ minWidth: col.minWidth }}>
                  {col.headerName}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {loading
              ? skeletonRows.map((_, i) => (
                  <TableRow key={i}>
                    {columns.map((col) => (
                      <TableCell key={col.field}>
                        <Skeleton variant="text" />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              : rows.length === 0
              ? (
                  <TableRow>
                    <TableCell colSpan={columns.length}>
                      {emptyContent || (
                        <Box sx={{ py: 6, textAlign: 'center', color: 'text.secondary' }}>
                          <InboxIcon sx={{ fontSize: 48, mb: 1, opacity: 0.3 }} />
                          <Typography variant="body2">{emptyMessage}</Typography>
                        </Box>
                      )}
                    </TableCell>
                  </TableRow>
                )
              : rows.map((row, idx) => (
                  <TableRow
                    key={row.id ?? idx}
                    hover
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    sx={{ ...(onRowClick ? { cursor: 'pointer' } : {}),
                          '& > td': { borderBottom: '1px solid #F1F3F7', py: 1.1 },
                          ...(getRowSx ? getRowSx(row) : {}) }}
                  >
                    {columns.map((col) => (
                      <TableCell
                        key={col.field}
                        align={col.align || 'left'}
                        onClick={col.field === 'actions' ? (e) => e.stopPropagation() : undefined}
                      >
                        {col.renderCell ? col.renderCell(row) : row[col.field]}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
          </TableBody>
        </Table>
      </TableContainer>
      {onPageChange && (
        <TablePagination
          component="div"
          count={totalCount}
          page={page}
          rowsPerPage={rowsPerPage}
          onPageChange={onPageChange}
          onRowsPerPageChange={onRowsPerPageChange}
          rowsPerPageOptions={[5, 10, 20, 25, 50]}
        />
      )}
    </Paper>
  );
};

export default DataTable;
