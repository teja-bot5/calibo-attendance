// One divided container with at most four figures. Not a tile grid: one surface, hairlines between cells.
// items: [{ label, value, unit?, note? }]. Figures stay in ink — never coloured, zeros included.
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";

const MAX = 4;

export default function KpiStrip({ items = [], ...props }) {
  if (import.meta.env.DEV && items.length > MAX) {
    console.warn(`KpiStrip shows at most ${MAX} figures; got ${items.length}.`);
  }
  const shown = items.slice(0, MAX);
  const n = shown.length;
  if (!n) return null;

  // Phone: 4 figures wrap to 2×2; 2 or 3 stay on one row.
  const phoneCols = n === 4 ? 2 : n;

  return (
    <Box
      component="dl"
      {...props}
      sx={[
        (t) => ({
          m: 0,
          display: "grid",
          gridTemplateColumns: { xs: `repeat(${phoneCols}, minmax(0, 1fr))`, lg: `repeat(${n}, minmax(0, 1fr))` },
          gap: "1px",
          bgcolor: "divider",
          border: `1px solid ${t.palette.divider}`,
          borderRadius: `${t.radius.card}px`,
          overflow: "hidden",
        }),
        ...(Array.isArray(props.sx) ? props.sx : [props.sx]),
      ]}
    >
      {shown.map((item) => (
        <Box
          key={item.label}
          sx={{
            bgcolor: "background.paper",
            p: { xs: 4, lg: 5 },
            display: "flex",
            flexDirection: "column",
            gap: 1,
            minWidth: 0,
          }}
        >
          <Typography component="dt" variant="body2" color="text.secondary" sx={{ textWrap: "balance" }}>
            {item.label}
          </Typography>
          <Typography component="dd" variant="figure" sx={{ m: 0, display: "block" }}>
            {item.value}
            {item.unit && (
              <Typography component="span" sx={{ font: "inherit", color: "text.secondary" }}>
                {item.unit}
              </Typography>
            )}
          </Typography>
          {item.note && (
            <Typography component="dd" variant="body2" color="text.secondary" sx={{ m: 0 }}>
              {item.note}
            </Typography>
          )}
        </Box>
      ))}
    </Box>
  );
}
