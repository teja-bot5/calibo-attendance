// Small admin-only variants of the shared pieces (the shared ones in src/ui stay untouched).
import { useState } from "react";
import Box from "@mui/material/Box";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Typography from "@mui/material/Typography";
import { Pill } from "../../../ui/bits";

/** A read-only outlined pill beside the page title ("Thu 10 Dec"). */
export function InfoPill({ children, sx }) {
  return (
    <Box
      component="span"
      sx={[
        (t) => ({
          display: "inline-flex",
          alignItems: "center",
          height: 36,
          px: 3.5,
          borderRadius: 999,
          border: `1px solid ${t.colors.field}`,
          fontSize: 13,
          fontWeight: 500,
          whiteSpace: "nowrap",
          flex: "none",
        }),
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {children}
    </Box>
  );
}

/** Two or more filter pills where the chosen one is ink ("All batches · Not marked"). */
export function PillChoice({ value, onChange, options, label }) {
  return (
    <Box role="radiogroup" aria-label={label} sx={{ display: "flex", gap: 2, flexWrap: "wrap" }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pill key={o.value} role="radio" aria-checked={on} dark={on} onClick={() => !on && onChange(o.value)}>
            {o.label}
          </Pill>
        );
      })}
    </Box>
  );
}

/** A small label over a value, for detail panels ("Class days" / "Mon–Sat"). */
export function Field({ label, children, sx }) {
  return (
    <Box sx={[{ minWidth: 0 }, ...(Array.isArray(sx) ? sx : [sx])]}>
      <Typography variant="caption" component="p" sx={{ color: "muted" }}>
        {label}
      </Typography>
      <Box sx={{ fontSize: 14, fontWeight: 600, mt: 0.5, overflowWrap: "anywhere" }}>{children}</Box>
    </Box>
  );
}

/** A plain text input in the design's field style (radius 18, 1px #E3E3E0). */
export const fieldSx = (t) => ({
  "& .MuiOutlinedInput-root": { borderRadius: `${t.radii.field}px`, fontSize: { xs: 16, sm: 14 } },
  "& .MuiOutlinedInput-notchedOutline": { borderColor: t.colors.field },
});

export const plural = (n, one, many) => `${n} ${n === 1 ? one : many || `${one}s`}`;

/** First names, written the way a person would: "Sneha", "Sneha and Ravi", "Sneha, Ravi and Priya". */
export const andList = (names) => {
  const u = [...new Set(names.filter(Boolean))];
  return u.length <= 1 ? u[0] || "" : `${u.slice(0, -1).join(", ")} and ${u[u.length - 1]}`;
};
export const firstName = (n = "") => n.trim().split(/\s+/)[0] || "";

/** A pill that opens a menu of choices ("+ Assign trainer"). items: [{value, label}]. */
export function MenuPill({ children, icon, items, onPick, disabled, label, dark }) {
  const [anchor, setAnchor] = useState(null);
  return (
    <>
      <Pill icon={icon} dark={dark} disabled={disabled || !items.length} aria-haspopup="menu" aria-label={label} onClick={(e) => setAnchor(e.currentTarget)}>
        {children}
      </Pill>
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}>
        {items.map((i) => (
          <MenuItem
            key={i.value}
            onClick={() => {
              setAnchor(null);
              onPick(i.value);
            }}
          >
            {i.label}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
