// DataTable (DESIGN.md §4.4): a light header row (12px muted), 52–58px rows, a thin divider, the first
// column as icon square / initials + name + sublabel. Status is coloured text. Row actions are small pills.
//   desk ≥1024: every column.   hybrid 600–1023: columns with `hide: "hybrid"` drop out.
//   phone <600: each row becomes a card line: lead + title/sub + the `trail` column on the right,
//               with `phoneExtra` content (e.g. action pills) under it.
// columns: [{ key, label, width ("1.2fr"), render(row), hide, align }]
// lead(row) → { icon | name, title, sub }   trail: the key of the column shown on the right on phone.
import Box from "@mui/material/Box";
import Skeleton from "@mui/material/Skeleton";
import Typography from "@mui/material/Typography";
import { IconSquare, Initials, Truncate } from "./bits";
import { useMode } from "./useMode";

function Lead({ lead, compact }) {
  if (!lead) return null;
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 3, minWidth: 0 }}>
      {lead.icon && <IconSquare icon={lead.icon} size={compact ? 38 : 40} tone={lead.tone} />}
      {lead.name && <Initials name={lead.name} size={34} fill={lead.fill} />}
      {lead.node}
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Truncate variant="subtitle1" title={typeof lead.title === "string" ? lead.title : undefined} sx={{ fontWeight: 600, color: lead.muted ? "awayText" : "ink" }}>
          {lead.title}
        </Truncate>
        {lead.sub && (
          <Truncate variant="caption" component="p" sx={{ fontSize: { xs: 12 }, color: "muted" }}>
            {lead.sub}
          </Truncate>
        )}
      </Box>
    </Box>
  );
}

export function TableSkeleton({ rows = 4 }) {
  return (
    <Box role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <Box key={i} sx={{ display: "flex", alignItems: "center", gap: 3, height: 56 }}>
          <Skeleton variant="rounded" width={38} height={38} sx={{ borderRadius: "10px", flex: "none" }} />
          <Box sx={{ flex: 1 }}>
            <Skeleton variant="rounded" height={10} sx={{ width: "60%", maxWidth: 180, borderRadius: 999 }} />
            <Skeleton variant="rounded" height={8} sx={{ width: "40%", maxWidth: 120, mt: 1.5, borderRadius: 999 }} />
          </Box>
        </Box>
      ))}
    </Box>
  );
}

export default function DataTable({
  columns,
  rows,
  rowKey = (r) => r.id,
  lead,
  leadLabel,
  leadWidth = "2.3fr",
  trail,
  phoneExtra,
  onRowClick,
  rowSx,
  empty,
  label,
  loading,
  dividers = true,
  dense,
}) {
  const mode = useMode();
  if (loading) return <TableSkeleton />;
  if (!rows?.length) return empty || null;

  if (mode === "phone") {
    const trailCol = columns.find((c) => c.key === trail);
    return (
      <Box role="list" aria-label={label}>
        {rows.map((r) => (
          <Box
            key={rowKey(r)}
            role="listitem"
            onClick={onRowClick ? () => onRowClick(r) : undefined}
            {...(onRowClick ? { tabIndex: 0, onKeyDown: (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onRowClick(r)) } : {})}
            sx={[
              (t) => ({
                py: 2,
                minHeight: 56,
                borderBottom: dividers ? `1px solid ${t.colors.line2}` : 0,
                cursor: onRowClick ? "pointer" : "default",
                "&:focus-visible": { outline: `2px solid ${t.colors.ink}`, outlineOffset: 2, borderRadius: "8px" },
              }),
              ...(rowSx ? [rowSx(r)] : []),
            ]}
          >
            <Box sx={{ display: "flex", alignItems: "center", gap: 3, minHeight: 40 }}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Lead lead={lead?.(r)} compact />
              </Box>
              {trailCol && <Box sx={{ flex: "none", maxWidth: "50%", textAlign: "right", fontSize: 13 }}>{trailCol.render(r)}</Box>}
            </Box>
            {phoneExtra && phoneExtra(r)}
          </Box>
        ))}
      </Box>
    );
  }

  const cols = columns.filter((c) => !(mode === "hybrid" && c.hide === "hybrid"));
  const template = [lead ? `minmax(0, ${leadWidth})` : null, ...cols.map((c) => `minmax(0, ${c.width || "1fr"})`)].filter(Boolean).join(" ");
  const cell = { display: "flex", alignItems: "center", minWidth: 0, pr: 3 };

  return (
    <Box role="table" aria-label={label} sx={{ minWidth: 0 }}>
      <Box role="rowgroup">
        <Box role="row" sx={{ display: "grid", gridTemplateColumns: template, mb: 1.5 }}>
          {lead && (
            <Typography role="columnheader" variant="caption" sx={{ ...cell }}>
              {leadLabel}
            </Typography>
          )}
          {cols.map((c) => (
            <Typography key={c.key} role="columnheader" variant="caption" sx={{ ...cell, justifyContent: c.align === "right" ? "flex-end" : "flex-start", pr: c.align === "right" ? 0 : 3 }}>
              {c.label}
            </Typography>
          ))}
        </Box>
      </Box>
      <Box role="rowgroup">
        {rows.map((r) => (
          <Box
            key={rowKey(r)}
            role="row"
            onClick={onRowClick ? () => onRowClick(r) : undefined}
            {...(onRowClick ? { tabIndex: 0, onKeyDown: (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onRowClick(r)) } : {})}
            sx={[
              (t) => ({
                display: "grid",
                gridTemplateColumns: template,
                alignItems: "center",
                minHeight: dense ? 52 : 54,
                py: 1,
                borderBottom: dividers ? `1px solid ${t.colors.line2}` : 0,
                fontSize: 14,
                fontWeight: 500,
                cursor: onRowClick ? "pointer" : "default",
                "&:hover": onRowClick ? { bgcolor: "well" } : undefined,
                "&:focus-visible": { outline: `2px solid ${t.colors.ink}`, outlineOffset: -2, borderRadius: "8px" },
              }),
              ...(rowSx ? [rowSx(r)] : []),
            ]}
          >
            {lead && (
              <Box role="cell" sx={cell}>
                <Lead lead={lead(r)} />
              </Box>
            )}
            {cols.map((c) => (
              <Box key={c.key} role="cell" sx={{ ...cell, justifyContent: c.align === "right" ? "flex-end" : "flex-start", pr: c.align === "right" ? 0 : 3, overflowWrap: "anywhere" }}>
                {c.render(r)}
              </Box>
            ))}
          </Box>
        ))}
      </Box>
    </Box>
  );
}
