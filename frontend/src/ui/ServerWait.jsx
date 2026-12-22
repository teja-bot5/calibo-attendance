// Shown while the session is being restored. The API runs on a free server that sleeps when idle and can
// take up to a minute to wake, so after a moment we say so instead of showing a blank page. If the server
// can't be reached at all, we say that and offer a retry (the sign-in is kept).
import { useEffect, useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Typography from "@mui/material/Typography";

export default function ServerWait({ down = false }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 1200);
    return () => clearTimeout(t);
  }, []);
  if (!down && !slow) return null;
  return (
    <Box role="status" aria-live="polite" sx={{ minHeight: "100dvh", display: "flex", alignItems: "center", justifyContent: "center", px: 5, bgcolor: "paper" }}>
      <Box sx={{ maxWidth: 360, textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 2.5 }}>
        {!down && <CircularProgress size={28} thickness={5} sx={{ color: "ink" }} />}
        <Typography variant="h3" component="h1">{down ? "Can't reach the server" : "Waking the server"}</Typography>
        <Typography sx={{ color: "muted", fontSize: 14 }}>
          {down ? "It may be starting up or your connection dropped. You're still signed in." : "This can take up to a minute after a quiet spell."}
        </Typography>
        {down && <Button onClick={() => window.location.reload()}>Try again</Button>}
      </Box>
    </Box>
  );
}
