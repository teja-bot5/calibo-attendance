// The class-day circles (V5ABatches "Class days"): M T W T F S S, ink when the batch meets that day.
// With onChange they toggle; without it they only show.
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";

const LETTER = ["M", "T", "W", "T", "F", "S", "S"];
const NAME = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export default function WeekdayDots({ value = [], onChange, disabled, size = 38 }) {
  const toggle = (d) => onChange(value.includes(d) ? value.filter((x) => x !== d) : [...value, d].sort((a, b) => a - b));
  return (
    <Box role="group" aria-label="Class days" sx={{ display: "flex", flexWrap: "wrap", gap: 1.5 }}>
      {LETTER.map((l, d) => {
        const on = value.includes(d);
        const sx = (t) => ({
          width: size,
          height: size,
          borderRadius: "50%",
          display: "grid",
          placeItems: "center",
          fontSize: 12,
          fontWeight: 700,
          bgcolor: on ? "ink" : "paper",
          color: on ? "paper" : "placeholder",
          border: `1px solid ${on ? t.colors.ink : t.colors.line}`,
          flex: "none",
          "@media (pointer: coarse)": { width: Math.max(size, 40), height: Math.max(size, 40) },
          // Tablet widths have room for seven 44px targets in a row; phones keep 40 so they fit at 320.
          "@media (min-width: 600px) and (max-width: 1023.98px)": { width: Math.max(size, 44), height: Math.max(size, 44) },
          "&:focus-visible": { outline: `2px solid ${t.colors.ink}`, outlineOffset: 2 },
          "&.Mui-disabled": { opacity: 0.6 },
        });
        return onChange ? (
          <ButtonBase key={d} aria-pressed={on} aria-label={NAME[d]} disabled={disabled} onClick={() => toggle(d)} sx={sx}>
            {l}
          </ButtonBase>
        ) : (
          <Box key={d} component="span" role="img" aria-label={`${NAME[d]}: ${on ? "class" : "no class"}`} sx={sx}>
            {l}
          </Box>
        );
      })}
    </Box>
  );
}
