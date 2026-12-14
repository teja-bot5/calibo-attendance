// States (DESIGN.md §4.12).
//   Loading: skeleton blocks in the same shapes (blue hero, pastel cards at 60%, rows). No spinner.
//   Empty:   a friendly title, one line of text and one primary action, over three straight pastel tiles.
//   Error:   an outlined card with a retry icon, title, reassurance, Try again (+ an optional second
//            action), and a line with when it happened and the error code.
import { Link as RouterLink } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Skeleton from "@mui/material/Skeleton";
import Typography from "@mui/material/Typography";
import { RotateCcw } from "lucide-react";
import { Icon } from "./bits";
import { PastelRow } from "./Cards";
import { TableSkeleton } from "./DataTable";
import { timeIst } from "../lib/dates";

const bar = (w, h = 10, sx) => <Skeleton variant="rounded" height={h} sx={[{ width: w, borderRadius: 999 }, sx]} />;

export function HeroSkeleton({ height }) {
  return (
    <Box
      role="status"
      aria-label="Loading"
      sx={(t) => ({
        bgcolor: "blue",
        borderRadius: { xs: `${t.radii.cardPhone}px`, lg: `${t.radii.card}px` },
        height: height || { xs: 186, lg: 236 },
        p: { xs: "18px", lg: "22px 24px" },
        display: "flex",
        flexDirection: "column",
        "& .MuiSkeleton-root": { bgcolor: "rgba(93,169,242,.12)" },
      })}
    >
      {bar(90, 28, { borderRadius: "8px" })}
      {bar("55%", 10, { mt: 2.5 })}
      <Skeleton variant="rounded" sx={{ mt: "auto", height: 40, borderRadius: "10px" }} />
    </Box>
  );
}

export function CardsSkeleton({ count = 3, height }) {
  const fills = ["mint", "butter", "lavender", "stone"];
  return (
    <PastelRow height={height}>
      {Array.from({ length: count }, (_, i) => (
        <Box key={i} sx={(t) => ({ height: "100%", borderRadius: `${t.radii.card}px`, bgcolor: fills[i % 4], opacity: 0.6 })} />
      ))}
    </PastelRow>
  );
}

export { TableSkeleton };

/** A whole screen loading: hero, cards, rows. */
export function ScreenSkeleton({ hero = true, cards = 3, rows = 2 }) {
  return (
    <Box role="status" aria-label="Loading" sx={{ display: "flex", flexDirection: "column", gap: 5.5 }}>
      {hero && <HeroSkeleton />}
      {cards > 0 && <CardsSkeleton count={cards} />}
      {rows > 0 && <TableSkeleton rows={rows} />}
    </Box>
  );
}

export function EmptyState({ title, children, action, sx }) {
  return (
    <Box sx={[{ textAlign: "center", py: { xs: 8, lg: 12 }, px: 4, maxWidth: 440, mx: "auto" }, ...(Array.isArray(sx) ? sx : [sx])]}>
      <Box aria-hidden sx={{ display: "flex", justifyContent: "center", gap: 1.5 }}>
        {["mint", "butter", "lavender"].map((f) => (
          <Box key={f} sx={{ width: 44, height: 56, borderRadius: "14px", bgcolor: f }} />
        ))}
      </Box>
      <Typography variant="h3" component="h2" sx={{ mt: 5.5, fontSize: { xs: 22, lg: 22 } }}>
        {title}
      </Typography>
      {children && (
        <Typography variant="body2" sx={{ mt: 1.5, textWrap: "pretty" }}>
          {children}
        </Typography>
      )}
      {action && (
        <Button
          {...(action.to ? { component: RouterLink, to: action.to } : { onClick: action.onClick })}
          sx={{ mt: 5, height: 48, px: 6 }}
        >
          {action.label}
        </Button>
      )}
    </Box>
  );
}

/** Quiet inline empty line for a section ("No leave requests waiting."). */
export function EmptyLine({ children }) {
  return (
    <Typography variant="body2" sx={{ py: 4, color: "muted" }}>
      {children}
    </Typography>
  );
}

export function ErrorState({ error, onRetry, title, secondary, sx }) {
  const offline = error?.status === 0;
  const code = error?.status ? `Error code ${error.status}` : offline ? "No connection" : null;
  return (
    <Box sx={sx}>
      <Box role="alert" sx={(t) => ({ border: `1px solid ${t.colors.line}`, borderRadius: { xs: `${t.radii.cardPhone}px`, lg: `${t.radii.card}px` }, p: 5.5, maxWidth: 560 })}>
        <Box sx={{ width: 46, height: 46, borderRadius: "14px", bgcolor: "errorTile", color: "warnText", display: "grid", placeItems: "center" }}>
          <Icon as={RotateCcw} size={20} />
        </Box>
        <Typography variant="h5" component="h2" sx={{ mt: 4, textWrap: "balance" }}>
          {title || (offline ? "Can't reach the server" : "This didn't load")}
        </Typography>
        <Typography variant="body2" sx={{ mt: 1.5, textWrap: "pretty" }}>
          {offline
            ? "Check your internet connection, then try again. Nothing you did is lost."
            : `${error?.status >= 500 ? "The server didn't answer." : error?.message || "Something went wrong."} Nothing you did is lost.`}
        </Typography>
        <Box sx={{ display: "flex", gap: 2, mt: 4.5, flexWrap: "wrap" }}>
          {onRetry && <Button onClick={onRetry}>Try again</Button>}
          {secondary && (
            <Button variant="outlined" {...(secondary.to ? { component: RouterLink, to: secondary.to } : { onClick: secondary.onClick })}>
              {secondary.label}
            </Button>
          )}
        </Box>
      </Box>
      <Typography variant="caption" component="p" sx={{ mt: 3.5, mx: 1 }}>
        Tried at {timeIst(new Date())}
        {code ? ` · ${code}` : ""}
      </Typography>
    </Box>
  );
}

/** Render loading / error / content for a useApi() result. */
export function Async({ state, loading, children, errorTitle }) {
  if (state.error) return <ErrorState error={state.error} onRetry={state.reload} title={errorTitle} />;
  if (state.loading && !state.data) return loading || <TableSkeleton />;
  return children(state.data);
}
