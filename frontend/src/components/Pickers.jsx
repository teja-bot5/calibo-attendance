// Filters used across screens: a batch select, a month stepper, and a segmented control.
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import MenuItem from "@mui/material/MenuItem";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { monthLabel, shiftMonth, thisMonth } from "../lib/dates";

/** batches: [{id, name}]. allLabel: adds an "all" option with value "". */
export function BatchSelect({ batches = [], value, onChange, label = "Batch", allLabel, sx }) {
  return (
    <TextField
      select
      label={label}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value)}
      slotProps={{ select: { displayEmpty: true } }}
      sx={[{ minWidth: 220 }, ...(Array.isArray(sx) ? sx : [sx])]}
    >
      {allLabel && <MenuItem value="">{allLabel}</MenuItem>}
      {batches.map((b) => (
        <MenuItem key={b.id} value={String(b.id)}>
          {b.name}
        </MenuItem>
      ))}
    </TextField>
  );
}

/** "‹ December 2026 ›". Never past this month unless allowFuture. */
export function MonthStepper({ value, onChange, allowFuture = false, min }) {
  const atMax = !allowFuture && value >= thisMonth();
  const atMin = min && value <= min;
  return (
    <Box sx={{ display: "inline-flex", alignItems: "center", gap: 1 }}>
      <IconButton aria-label="Previous month" onClick={() => onChange(shiftMonth(value, -1))} disabled={atMin} sx={{ width: 44, height: 44 }}>
        <ChevronLeft size={18} strokeWidth={1.5} aria-hidden />
      </IconButton>
      <Typography variant="subtitle1" component="p" aria-live="polite" sx={{ minWidth: 136, textAlign: "center", fontVariantNumeric: "tabular-nums" }}>
        {monthLabel(value)}
      </Typography>
      <IconButton aria-label="Next month" onClick={() => onChange(shiftMonth(value, 1))} disabled={atMax} sx={{ width: 44, height: 44 }}>
        <ChevronRight size={18} strokeWidth={1.5} aria-hidden />
      </IconButton>
    </Box>
  );
}

/** options: [{value, label}] */
export function Segmented({ value, onChange, options, label, sx }) {
  return (
    <Tabs
      value={value}
      onChange={(_, v) => onChange(v)}
      aria-label={label}
      variant="scrollable"
      scrollButtons={false}
      sx={[{ maxWidth: "100%" }, ...(Array.isArray(sx) ? sx : [sx])]}
    >
      {options.map((o) => (
        <Tab key={o.value} value={o.value} label={o.label} disableRipple />
      ))}
    </Tabs>
  );
}

/** A row of filters that wraps on phone. */
export function FilterBar({ children, sx }) {
  return (
    <Box sx={[{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: 3, mb: 6 }, ...(Array.isArray(sx) ? sx : [sx])]}>
      {children}
    </Box>
  );
}
