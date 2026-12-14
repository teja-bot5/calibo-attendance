// "–  3 days  +" in an outlined pill (V5ASettings). Whole numbers between min and max.
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";
import { Minus, Plus } from "lucide-react";
import { Icon } from "../../../ui/bits";

function Round({ icon, label, onClick, disabled }) {
  return (
    <ButtonBase
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      sx={{ width: { xs: 44, lg: 36 }, height: { xs: 44, lg: 36 }, borderRadius: 999, bgcolor: "stone", flex: "none", "&:hover": { bgcolor: "stoneHover" }, "&.Mui-disabled": { opacity: 0.4 } }}
    >
      <Icon as={icon} size={14} stroke={2} />
    </ButtonBase>
  );
}

export default function Stepper({ value, onChange, min = 0, max = 60, unit, label }) {
  const n = Number(value) || 0;
  const word = typeof unit === "function" ? unit(n) : unit;
  return (
    <Box role="group" aria-label={label} sx={(t) => ({ display: "inline-flex", alignItems: "center", gap: 2, p: "4px", border: `1px solid ${t.colors.field}`, borderRadius: 999 })}>
      <Round icon={Minus} label={`Less ${label}`} disabled={n <= min} onClick={() => onChange(Math.max(min, n - 1))} />
      <Typography aria-live="polite" sx={{ minWidth: 76, textAlign: "center", fontSize: 16, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
        {n} {word}
      </Typography>
      <Round icon={Plus} label={`More ${label}`} disabled={n >= max} onClick={() => onChange(Math.min(max, n + 1))} />
    </Box>
  );
}
