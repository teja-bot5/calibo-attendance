// Signed-out screens (sign in, forgot / reset password): one narrow column on the page ground,
// the wordmark above the title. No card around the form: the page is the form.
import { useEffect } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";

export function Wordmark() {
  return (
    <Typography component="p" variant="h3" sx={{ fontWeight: 600, whiteSpace: "nowrap" }}>
      Calibo
      <Box component="span" sx={{ fontWeight: 400, color: "text.secondary", ml: 1.5 }}>
        Attendance
      </Box>
    </Typography>
  );
}

export default function AuthLayout({ title, subline, children, docTitle }) {
  useEffect(() => {
    document.title = `${docTitle || title} · Calibo Attendance`;
  }, [title, docTitle]);

  return (
    <Box
      component="main"
      sx={{
        minHeight: "100dvh",
        display: "flex",
        flexDirection: "column",
        px: 4,
        pt: { xs: 10, md: "max(64px, 14vh)" },
        pb: 10,
      }}
    >
      <Box sx={{ width: "100%", maxWidth: 400, mx: "auto" }}>
        <Wordmark />
        <Typography variant="h1" sx={{ mt: 10, textWrap: "balance" }}>
          {title}
        </Typography>
        {subline && (
          <Typography variant="body1" color="text.secondary" sx={{ mt: 2, textWrap: "pretty" }}>
            {subline}
          </Typography>
        )}
        <Box sx={{ mt: 8 }}>{children}</Box>
      </Box>
    </Box>
  );
}
