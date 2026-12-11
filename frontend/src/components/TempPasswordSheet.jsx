// The temporary password for a new account or a reset. Shown once, with a copy button.
// info: { full_name, email, temp_password } or null. who: "learner" | "trainer".
import { useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { Check, Copy } from "lucide-react";
import Sheet from "./Sheet";

export default function TempPasswordSheet({ info, onClose, who = "person" }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(info.temp_password);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked: the password is selectable, so it can still be copied by hand.
    }
  };
  return (
    <Sheet
      open={Boolean(info)}
      onClose={onClose}
      title="Temporary password"
      subline={`Shown once. Share it so the ${who} can sign in and choose their own.`}
      actions={
        <Button variant="contained" onClick={onClose}>
          Done
        </Button>
      }
    >
      {info && (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <Box sx={(t) => ({ p: 4, bgcolor: "sunken", borderRadius: `${t.radius.control}px` })}>
            <Typography variant="body1" sx={{ fontWeight: 500, overflowWrap: "anywhere" }}>
              {info.full_name}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>
              {info.email}
            </Typography>
            <Typography variant="figure" component="p" sx={{ mt: 3, userSelect: "all", overflowWrap: "anywhere" }}>
              {info.temp_password}
            </Typography>
          </Box>
          <Button
            variant="outlined"
            onClick={copy}
            startIcon={copied ? <Check size={18} strokeWidth={1.5} aria-hidden /> : <Copy size={18} strokeWidth={1.5} aria-hidden />}
            sx={{ alignSelf: "flex-start" }}
          >
            {copied ? "Copied" : "Copy password"}
          </Button>
        </Box>
      )}
    </Sheet>
  );
}
