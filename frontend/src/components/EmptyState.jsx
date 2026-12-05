// One sentence that says what will appear here, and at most one action. No illustration, no icon tile.
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";

// action: { label, onClick } or { label, component: Link, to }
function Action({ label, ...rest }) {
  return (
    <Button variant="outlined" {...rest}>
      {label}
    </Button>
  );
}

export default function EmptyState({ children, action, ...props }) {
  return (
    <Box
      {...props}
      sx={[
        (t) => ({
          bgcolor: "background.paper",
          border: `1px solid ${t.palette.divider}`,
          borderRadius: `${t.radius.card}px`,
          p: 5,
          maxWidth: 560,
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
          gap: 4,
        }),
        ...(Array.isArray(props.sx) ? props.sx : [props.sx]),
      ]}
    >
      <Typography variant="body1" color="text.secondary" sx={{ maxWidth: "52ch", textWrap: "pretty" }}>
        {children}
      </Typography>
      {action && <Action {...action} />}
    </Box>
  );
}
