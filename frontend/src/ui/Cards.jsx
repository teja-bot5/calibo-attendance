// Cards (DESIGN.md §4.2–4.5): PastelCard + PastelRow, DarkActionCard, Banner, LockedTag.
import { Link as RouterLink } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { Lock } from "lucide-react";
import PhaseMark from "./PhaseMark";
import { Icon, Kebab } from "./bits";
import { touchArea } from "../theme";

/**
 * A pastel "asset" card: number + word, a sublabel, a 44px white square with a mark, a tiny note.
 * fill = meaning (mint / butter / lavender / stone). `to` makes the ⋮ open the related screen.
 */
export function PastelCard({ fill = "mint", value, word, sub, mark, note, to, toLabel, height, sx }) {
  return (
    <Box
      sx={[
        (t) => ({
          bgcolor: fill,
          borderRadius: { xs: `${t.radii.card}px` },
          p: { xs: "16px", sm: 4.5 },
          position: "relative",
          display: "flex",
          flexDirection: "column",
          minWidth: 0,
          height: height || "100%",
          minHeight: { xs: 150, lg: 0 },
        }),
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {to && <Kebab to={to} label={toLabel || `Open ${word}`} />}
      <Typography variant="h5" component="p" sx={{ pr: to ? 6 : 0, overflowWrap: "anywhere", fontSize: { xs: "clamp(18px, 5.2vw, 20px)", lg: 22 } }}>
        {value}{" "}
        <Box component="span" sx={{ fontWeight: 600 }}>
          {word}
        </Box>
      </Typography>
      {sub && (
        <Typography variant="body2" sx={{ mt: 1, overflowWrap: "anywhere" }}>
          {sub}
        </Typography>
      )}
      <Box sx={{ mt: "auto", pt: 3, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2 }}>
        <Box sx={{ width: 44, height: 44, borderRadius: "12px", bgcolor: "paper", display: "grid", placeItems: "center", flex: "none" }}>
          {typeof mark === "string" ? <PhaseMark kind={mark} /> : mark}
        </Box>
        {note && (
          <Typography variant="caption" sx={{ color: "muted3", textAlign: "right", minWidth: 0 }} noWrap>
            {note}
          </Typography>
        )}
      </Box>
    </Box>
  );
}

/**
 * A row of pastel cards. Phone: horizontal scroll, ~2.25 cards in view (136–168px) so the next one peeks.
 * Hybrid: up to 200px cards in a row. Desk: equal 1fr columns at the given height.
 */
export function PastelRow({ children, height = { xs: 150, lg: 236 }, label, sx }) {
  return (
    <Box
      role="list"
      aria-label={label}
      sx={[
        (t) => ({
          display: "grid",
          gap: { xs: 2.5, lg: 3.5 },
          height,
          "& > *": { minWidth: 0 },
          [t.breakpoints.down("sm")]: {
            gridAutoFlow: "column",
            // about 2.25 cards in view so the next one always peeks (136px at 360, ~168px at 430)
            gridAutoColumns: `clamp(136px, calc((100vw - ${2 * t.frame.edgePhone}px) / 2.25), 168px)`,
            overflowX: "auto",
            scrollSnapType: "x mandatory",
            scrollPaddingInline: `${t.frame.edgePhone}px`,
            mx: `-${t.frame.edgePhone}px`,
            px: `${t.frame.edgePhone}px`,
            scrollbarWidth: "none",
            "&::-webkit-scrollbar": { display: "none" },
            overscrollBehaviorX: "contain",
            "& > *": { scrollSnapAlign: "start" },
          },
          [t.breakpoints.up("sm")]: { gridAutoFlow: "column", gridAutoColumns: "minmax(0, 1fr)" },
        }),
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {[children].flat().filter(Boolean).map((c, i) => (
        <Box role="listitem" key={i} sx={{ height: "100%" }}>
          {c}
        </Box>
      ))}
    </Box>
  );
}

/**
 * The one dark action card (DESIGN.md §4.5): a bold headline with one word in an outlined pill
 * (not rotated: no tilt anywhere), line-art rectangles in the corner, one sky button, and the lighter
 * "shadow card" strip under it. Only for a real next action.
 * headline: [before, pillWord, after] or a node. action: {label, to | onClick, disabled}.
 */
export function DarkActionCard({ headline, body, action, minHeight, compact, sx }) {
  const [before, word, after] = Array.isArray(headline) ? headline : [headline];
  return (
    <Box sx={[{ position: "relative", pb: compact ? 0 : 1.5 }, ...(Array.isArray(sx) ? sx : [sx])]}>
      <Box
        sx={(t) => ({
          position: "relative",
          zIndex: 1,
          bgcolor: "ink2",
          color: "paper",
          borderRadius: { xs: `${t.radii.cardPhone}px`, lg: `${t.radii.card}px` },
          overflow: "hidden",
          p: { xs: 5.5, lg: 7 },
          minHeight: minHeight ?? { xs: 196, lg: 300 },
          display: "flex",
          flexDirection: "column",
        })}
      >
        <Box
          component="svg"
          aria-hidden
          width="220"
          height="170"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.2"
          sx={{ position: "absolute", right: -20, bottom: -20, color: "lineArt", width: { xs: 180, lg: 220 }, height: "auto" }}
          viewBox="0 0 220 170"
        >
          <rect x="40" y="30" width="190" height="130" rx="16" />
          <rect x="60" y="45" width="190" height="130" rx="16" />
          <rect x="80" y="60" width="190" height="130" rx="16" />
        </Box>
        <Typography
          component="h2"
          sx={{ position: "relative", fontWeight: 700, letterSpacing: "-0.02em", fontSize: { xs: 21, lg: 26 }, lineHeight: 1.3, whiteSpace: "pre-line" }}
        >
          {before}
          {word && (
            <>
              {" "}
              <Box component="span" sx={{ display: "inline-block", border: "1.5px solid", borderColor: "paper", borderRadius: 999, px: 3, lineHeight: 1.2 }}>
                {word}
              </Box>{" "}
            </>
          )}
          {after}
        </Typography>
        {body && (
          <Typography sx={{ position: "relative", color: "onDark", fontSize: 13, lineHeight: 1.5, mt: 3, maxWidth: 300 }}>
            {body}
          </Typography>
        )}
        {action && (
          <Box sx={{ position: "relative", mt: "auto", pt: 5 }}>
            <Button
              {...(action.to ? { component: RouterLink, to: action.to } : { onClick: action.onClick })}
              disabled={action.disabled}
              sx={{
                ...touchArea,
                position: "relative",
                height: 42,
                px: 5.5,
                fontSize: 14,
                fontWeight: 600,
                bgcolor: "skyBtn",
                color: "ink",
                boxShadow: "0 8px 20px rgba(191,224,255,.25)",
                "&:hover": { bgcolor: "skyBtnHover" },
                "&.Mui-disabled": { bgcolor: "darkDisabled", color: "railIcon" },
              }}
            >
              {action.label}
            </Button>
          </Box>
        )}
      </Box>
      {!compact && <Box aria-hidden sx={{ position: "absolute", left: 14, right: 14, bottom: 0, height: 20, borderRadius: "0 0 20px 20px", bgcolor: "shadowCard" }} />}
    </Box>
  );
}

/**
 * Banner (DESIGN.md §4.9): an 18px-radius strip, blue = info/countdown, stone = locked, warn = needs care.
 * A white icon square, a title, a subline and an optional chip on the right.
 */
export function Banner({ tone = "blue", icon, title, sub, chip, action, sx, role }) {
  const warn = tone === "warn";
  return (
    <Box
      role={role}
      sx={[
        (t) => ({
          bgcolor: warn ? "warnFill" : tone,
          border: warn ? `1px solid ${t.colors.warnBorder}` : 0,
          borderRadius: `${t.radii.banner}px`,
          px: 3.5,
          py: 3,
          display: "flex",
          alignItems: "center",
          gap: 2.5,
          minWidth: 0,
        }),
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {icon && (
        <Box sx={{ width: 32, height: 32, borderRadius: "10px", bgcolor: "paper", display: "grid", placeItems: "center", flex: "none", color: warn ? "warnText" : "ink" }}>
          <Icon as={icon} size={16} />
        </Box>
      )}
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography sx={{ fontSize: 13, fontWeight: 700, color: warn ? "warnText" : "ink", overflowWrap: "anywhere" }}>{title}</Typography>
        {sub && <Typography sx={{ fontSize: 12, color: warn ? "warnText" : "muted2", mt: 0.25, overflowWrap: "anywhere" }}>{sub}</Typography>}
      </Box>
      {chip && (
        <Box component="span" sx={{ height: 28, px: 2.5, borderRadius: 999, bgcolor: "ink", color: "paper", fontSize: 11, fontWeight: 700, display: "inline-flex", alignItems: "center", flex: "none", whiteSpace: "nowrap" }}>
          {chip}
        </Box>
      )}
      {action}
    </Box>
  );
}

/** LockedTag (DESIGN.md §4.7): lavender pill with a lock, "On leave". */
export function LockedTag({ children = "On leave", tone = "lavender", sx }) {
  return (
    <Box
      component="span"
      sx={[
        { height: 30, px: 2.5, borderRadius: 999, bgcolor: tone, display: "inline-flex", alignItems: "center", gap: 1.25, fontSize: 11, fontWeight: 600, whiteSpace: "nowrap", flex: "none", color: "ink" },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      <Icon as={Lock} size={11} stroke={2} />
      {children}
    </Box>
  );
}

/** A plain outlined card (lists, forms, details). */
export function Panel({ children, sx, tone, ...rest }) {
  return (
    <Box
      {...rest}
      sx={[
        (t) => ({
          border: tone ? 0 : `1px solid ${t.colors.line}`,
          bgcolor: tone || "paper",
          borderRadius: { xs: `${t.radii.cardPhone}px`, lg: `${t.radii.card}px` },
          p: { xs: 4.5, lg: 6 },
          minWidth: 0,
        }),
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {children}
    </Box>
  );
}
