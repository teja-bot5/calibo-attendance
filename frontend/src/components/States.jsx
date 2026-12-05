// Loading and error states for a screen or a section. Loading = quiet grey bars in the shape of
// what's coming (no spinner on page load); error = what happened + one way to retry.
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Skeleton from "@mui/material/Skeleton";
import Typography from "@mui/material/Typography";

export function LoadingRows({ rows = 4, height = 56, label = "Loading" }) {
  return (
    <Box
      role="status"
      aria-label={label}
      sx={(t) => ({
        bgcolor: "background.paper",
        border: `1px solid ${t.palette.divider}`,
        borderRadius: `${t.radius.card}px`,
        px: 4,
      })}
    >
      {Array.from({ length: rows }, (_, i) => (
        <Box
          key={i}
          sx={(t) => ({ height, display: "flex", alignItems: "center", gap: 3, borderTop: i ? `1px solid ${t.palette.divider}` : "none" })}
        >
          <Skeleton variant="text" animation={false} sx={{ flex: 1, maxWidth: 220 - (i % 3) * 40, bgcolor: "sunken" }} />
          <Skeleton variant="text" animation={false} sx={{ width: 64, bgcolor: "sunken" }} />
        </Box>
      ))}
    </Box>
  );
}

export function LoadingBlock({ height = 160, label = "Loading" }) {
  return (
    <Skeleton
      role="status"
      aria-label={label}
      variant="rounded"
      animation={false}
      sx={(t) => ({ height, borderRadius: `${t.radius.card}px`, bgcolor: "sunken" })}
    />
  );
}

export function ErrorState({ error, onRetry, children }) {
  const offline = error?.status === 0;
  return (
    <Box
      role="alert"
      sx={(t) => ({
        bgcolor: "background.paper",
        border: `1px solid ${t.palette.divider}`,
        borderRadius: `${t.radius.card}px`,
        p: 5,
        maxWidth: 560,
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-start",
        gap: 4,
      })}
    >
      <Box>
        <Typography variant="body1" sx={{ fontWeight: 500 }}>
          {children || (offline ? "Can't reach the server." : "This didn't load.")}
        </Typography>
        <Typography variant="body1" color="text.secondary" sx={{ mt: 1, textWrap: "pretty" }}>
          {offline ? "Check your internet connection, then try again." : error?.message}
        </Typography>
      </Box>
      {onRetry && (
        <Button variant="outlined" onClick={onRetry}>
          Try again
        </Button>
      )}
    </Box>
  );
}

/** Render loading / error / content for a useApi() result. */
export function Async({ state, loading, children }) {
  if (state.error) return <ErrorState error={state.error} onRetry={state.reload} />;
  if (state.loading && !state.data) return loading || <LoadingRows />;
  return children(state.data);
}
