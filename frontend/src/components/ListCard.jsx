// A white surface with hairline rows: the default way to show a list on every screen.
// Rows are 56px on phone, 48px on desktop. A row with `to` or `onClick` is a button/link.
import { Link } from "react-router-dom";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";
import { ChevronRight } from "lucide-react";
import { CountBadge } from "./Chips";

export function ListCard({ children, sx, ...props }) {
  return (
    <Box
      component="ul"
      {...props}
      sx={[
        (t) => ({
          listStyle: "none",
          m: 0,
          p: 0,
          bgcolor: "background.paper",
          border: `1px solid ${t.palette.divider}`,
          borderRadius: `${t.radius.card}px`,
          overflow: "hidden",
          "& > li + li": { borderTop: `1px solid ${t.palette.divider}` },
        }),
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {children}
    </Box>
  );
}

/**
 * primary / secondary: the two text lines. end: right-side content (a chip, a figure, actions).
 * to | onClick: makes the row pressable (with a chevron for links).
 */
export function Row({ primary, secondary, start, end, to, onClick, children, chevron, sx, ...props }) {
  const pressable = Boolean(to || onClick);
  const body = (
    <>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        {typeof primary === "string" ? (
          <Typography variant="body1" sx={{ fontWeight: 500 }} noWrap>
            {primary}
          </Typography>
        ) : (
          primary
        )}
        {secondary &&
          (typeof secondary === "string" ? (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, textWrap: "pretty" }}>
              {secondary}
            </Typography>
          ) : (
            secondary
          ))}
        {children}
      </Box>
      {end && <Box sx={{ display: "flex", alignItems: "center", gap: 2, flexShrink: 0 }}>{end}</Box>}
      {pressable && (chevron ?? Boolean(to)) && (
        <Box component="span" sx={{ color: "text.disabled", display: "flex", ml: -1 }}>
          <ChevronRight size={18} strokeWidth={1.5} aria-hidden />
        </Box>
      )}
    </>
  );
  const rowSx = (t) => ({
    display: "flex",
    alignItems: "center",
    gap: 3,
    width: "100%",
    minHeight: { xs: t.layout.rowPhone, lg: t.layout.rowDesktop },
    px: 4,
    py: 2.5,
    textAlign: "left",
    color: "text.primary",
    textDecoration: "none",
  });

  // start: a control before the row (a selection checkbox). It sits outside the pressable area.
  if (start) {
    return (
      <Box component="li" {...props} sx={{ display: "flex", alignItems: "center", pl: 1 }}>
        {start}
        <Box sx={{ flex: 1, minWidth: 0 }}>
          {pressable ? (
            <ButtonBase
              component={to ? Link : "button"}
              to={to}
              onClick={onClick}
              sx={[rowSx, { pl: 1, "&:hover": { bgcolor: "action.hover" }, "&.Mui-focusVisible": { outlineOffset: -2 } }, ...(Array.isArray(sx) ? sx : [sx])]}
            >
              {body}
            </ButtonBase>
          ) : (
            <Box sx={[rowSx, { pl: 1 }, ...(Array.isArray(sx) ? sx : [sx])]}>{body}</Box>
          )}
        </Box>
      </Box>
    );
  }

  return (
    <Box component="li" {...props}>
      {pressable ? (
        <ButtonBase
          component={to ? Link : "button"}
          to={to}
          onClick={onClick}
          sx={[rowSx, { "&:hover": { bgcolor: "action.hover" }, "&.Mui-focusVisible": { outlineOffset: -2 } }, ...(Array.isArray(sx) ? sx : [sx])]}
        >
          {body}
        </ButtonBase>
      ) : (
        <Box sx={[rowSx, ...(Array.isArray(sx) ? sx : [sx])]}>{body}</Box>
      )}
    </Box>
  );
}

/**
 * A small group heading above a list ("Waiting for you", "Decided"). Sentence case, never uppercase.
 * count: a badge right after the title. countTone="accent" when the count is waiting on the reader.
 */
export function GroupTitle({ children, end, count, countTone, countUnit, sx }) {
  return (
    <Box sx={[{ display: "flex", alignItems: "center", gap: 3, mb: 3, mt: 8, "&:first-of-type": { mt: 0 } }, ...(Array.isArray(sx) ? sx : [sx])]}>
      <Box sx={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 2 }}>
        <Typography variant="h3" component="h2">
          {children}
        </Typography>
        <CountBadge value={count} tone={countTone} unit={countUnit} />
      </Box>
      {end}
    </Box>
  );
}
