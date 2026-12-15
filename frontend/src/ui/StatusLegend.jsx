// The legend wherever status marks or fills show: Present · Late · Absent · On leave, then one line
// saying what "On leave" means. Shared by every role's screens (words from theme.js `statusLabel`).
//   variant "fill"  small coloured squares (calendar days)
//   variant "mark"  the PhaseMark glyphs (lists, roll call, strips)
//   unmarked        adds "Not marked" (dotted ring) for grids that show unmarked days
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import PhaseMark from "./PhaseMark";
import { LEAVE_NOTE, statusFill, statusLabel } from "../theme";

const ORDER = [
  ["PRESENT", "present"],
  ["LATE", "late"],
  ["ABSENT", "absent"],
  ["ON_LEAVE", "leave"],
];

export default function StatusLegend({ variant = "mark", note = true, unmarked = false, sx }) {
  return (
    <Box sx={[{ minWidth: 0 }, ...(Array.isArray(sx) ? sx : [sx])]}>
      <Box component="ul" aria-label="Legend" sx={{ display: "flex", flexWrap: "wrap", columnGap: { xs: 3, lg: 4 }, rowGap: 1.5, listStyle: "none", m: 0, p: 0 }}>
        {ORDER.map(([status, kind]) => (
          <Box component="li" key={status} sx={{ display: "flex", alignItems: "center", gap: 1.5, fontSize: 12, color: "muted2", whiteSpace: "nowrap" }}>
            {variant === "fill" ? (
              <Box aria-hidden sx={(t) => ({ width: 11, height: 11, borderRadius: "4px", bgcolor: statusFill(status), border: `1px solid ${t.colors.line}`, flex: "none" })} />
            ) : (
              <PhaseMark kind={kind} size={12} />
            )}
            {statusLabel(status)}
          </Box>
        ))}
        {unmarked && (
          <Box component="li" sx={{ display: "flex", alignItems: "center", gap: 1.5, fontSize: 12, color: "muted2", whiteSpace: "nowrap" }}>
            <PhaseMark kind="waiting" size={12} />
            {statusLabel(null)}
          </Box>
        )}
      </Box>
      {note && <Typography sx={{ fontSize: 12, color: "muted", mt: 1.5, textWrap: "pretty" }}>{LEAVE_NOTE}</Typography>}
    </Box>
  );
}
