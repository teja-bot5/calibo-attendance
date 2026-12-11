// A list of records that fits the width (DESIGN.md "Tables"):
//   ≥1024px: a real table — hairline rows, no zebra, sticky header, numbers right-aligned.
//   <1024px: the same rows as cards (ListCard rows), one per record.
// columns: [{ key, label, render(row), align: "right", width, nowrap }]
// card(row): { primary, secondary, end } for the phone row.
// onRowClick(row): opens the record (a side sheet on desktop, a bottom sheet on phone).
// selection: { selected: Set, onToggle(id), onToggleAll(), label(row) } adds checkboxes.
import Box from "@mui/material/Box";
import Checkbox from "@mui/material/Checkbox";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useTheme } from "@mui/material/styles";
import { ChevronRight } from "lucide-react";
import { ListCard, Row } from "./ListCard";

export default function DataTable({ columns, rows, rowKey, onRowClick, card, selection, label, sx }) {
  const t = useTheme();
  const desktop = useMediaQuery(t.breakpoints.up("lg"), { noSsr: true });

  if (!desktop) {
    return (
      <ListCard aria-label={label} sx={sx}>
        {rows.map((r) => {
          const id = rowKey(r);
          const c = card(r);
          return (
            <Row
              key={id}
              onClick={onRowClick ? () => onRowClick(r) : undefined}
              chevron={Boolean(onRowClick)}
              start={
                selection ? (
                  <Checkbox
                    checked={selection.selected.has(id)}
                    onChange={() => selection.onToggle(id)}
                    slotProps={{ input: { "aria-label": `Select ${selection.label(r)}` } }}
                  />
                ) : undefined
              }
              {...c}
            />
          );
        })}
      </ListCard>
    );
  }

  const ids = rows.map(rowKey);
  const all = selection && ids.length > 0 && ids.every((i) => selection.selected.has(i));
  const some = selection && !all && ids.some((i) => selection.selected.has(i));

  return (
    <Box
      sx={[
        {
          bgcolor: "background.paper",
          border: `1px solid ${t.palette.divider}`,
          borderRadius: `${t.radius.card}px`,
          // clip, not hidden: the header stays sticky against the page scroll.
          overflow: "clip",
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      <Table aria-label={label} sx={{ tableLayout: "auto" }}>
        <TableHead>
          <TableRow>
            {selection && (
              <TableCell padding="checkbox" sx={headSx(t)}>
                <Checkbox
                  checked={Boolean(all)}
                  indeterminate={Boolean(some)}
                  onChange={selection.onToggleAll}
                  slotProps={{ input: { "aria-label": all ? "Clear selection" : "Select all shown" } }}
                />
              </TableCell>
            )}
            {columns.map((c) => (
              <TableCell key={c.key} align={c.align} sx={{ ...headSx(t), width: c.width, whiteSpace: "nowrap" }}>
                {c.label}
              </TableCell>
            ))}
            {onRowClick && <TableCell sx={{ ...headSx(t), width: 40 }} aria-label="Open" />}
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((r) => {
            const id = rowKey(r);
            const open = onRowClick ? () => onRowClick(r) : undefined;
            return (
              <TableRow
                key={id}
                hover={Boolean(open)}
                selected={selection?.selected.has(id)}
                onClick={open}
                tabIndex={open ? 0 : undefined}
                onKeyDown={open ? (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), open()) : undefined}
                sx={{
                  cursor: open ? "pointer" : undefined,
                  "&.MuiTableRow-hover:hover": { bgcolor: t.tokens.hover },
                  "&.Mui-selected, &.Mui-selected:hover": { bgcolor: t.tokens.selected },
                  "&:focus-visible": { outline: `2px solid ${t.tokens.text}`, outlineOffset: -2 },
                }}
              >
                {selection && (
                  <TableCell padding="checkbox" onClick={(e) => e.stopPropagation()}>
                    <Checkbox
                      checked={selection.selected.has(id)}
                      onChange={() => selection.onToggle(id)}
                      slotProps={{ input: { "aria-label": `Select ${selection.label(r)}` } }}
                    />
                  </TableCell>
                )}
                {columns.map((c) => (
                  <TableCell key={c.key} align={c.align} sx={{ whiteSpace: c.nowrap ? "nowrap" : undefined, verticalAlign: "middle" }}>
                    {c.render ? c.render(r) : r[c.key]}
                  </TableCell>
                ))}
                {open && (
                  <TableCell sx={{ color: "text.disabled", pr: 3 }}>
                    <Box sx={{ display: "flex" }}>
                      <ChevronRight size={18} strokeWidth={1.5} aria-hidden />
                    </Box>
                  </TableCell>
                )}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </Box>
  );
}

const headSx = (t) => ({
  position: "sticky",
  top: 0,
  zIndex: 1,
  bgcolor: t.tokens.surface,
  boxShadow: `inset 0 -1px 0 ${t.palette.divider}`,
  borderBottom: 0,
});

/** Two lines in one cell: the name, and a quiet line under it (a code, an email). */
export function CellStack({ primary, secondary }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography component="span" variant="body1" sx={{ display: "block", fontWeight: 500, overflowWrap: "anywhere" }}>
        {primary}
      </Typography>
      {secondary && (
        <Typography component="span" variant="body2" color="text.secondary" sx={{ display: "block", overflowWrap: "anywhere" }}>
          {secondary}
        </Typography>
      )}
    </Box>
  );
}
