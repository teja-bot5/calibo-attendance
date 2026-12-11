// PWA install prompt: shown once on phone, dismissible. Listens for
// beforeinstallprompt and offers a one-tap install (Add to Home Screen).
import { useEffect, useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import { Smartphone, X } from "lucide-react";

export default function InstallPrompt({ onDismiss }) {
  const [deferred, setDeferred] = useState(null);
  const [dismissed, setDismissed] = useState(() => {
    try { return localStorage.getItem("calibo_install_dismissed") === "1"; } catch { return false; }
  });
  const isIOS = /iPad|iPhone|iPod/.test(navigator.platform) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isInstallable = Boolean(deferred);

  useEffect(() => {
    if (dismissed) return;
    const handler = (e) => {
      e.preventDefault();
      setDeferred(e);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, [dismissed]);

  const install = async () => {
    if (!deferred) return;
    deferred.prompt();
    deferred.userChoice.then(() => setDismissed(true));
    try { localStorage.setItem("calibo_install_dismissed", "1"); } catch {}
    setDeferred(null);
  };

  if (dismissed || (!isInstallable && !isIOS)) return null;

  return (
    <Box
      sx={(t) => ({
        bgcolor: "background.paper",
        border: `1px solid ${t.palette.divider}`,
        borderRadius: `${t.radius.card}px`,
        p: { xs: 3, sm: 4 },
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 3,
        flexWrap: "wrap",
      })}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 2, minWidth: 0 }}>
        <Box component="span" sx={{ display: "flex", color: "text.secondary" }}>
          <Smartphone size={18} strokeWidth={1.5} aria-hidden />
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="body1" sx={{ fontWeight: 500, textWrap: "pretty" }}>
            Install Calibo Attendance
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {isInstallable || !isIOS
              ? "Open attendance in one tap from your home screen"
              : "In Safari, tap Share, then Add to Home Screen"}
          </Typography>
        </Box>
      </Box>
      <Box sx={{ display: "flex", gap: 1, flexShrink: 0 }}>
        {/* Outlined: the screen's one ink pill belongs to its main action. iOS has no install API,
            so there the card only explains the Share-sheet steps. */}
        {isInstallable && (
          <Button variant="outlined" size="small" onClick={install}>
            Install
          </Button>
        )}
        <IconButton
          aria-label="Dismiss"
          onClick={() => { setDismissed(true); try { localStorage.setItem("calibo_install_dismissed", "1"); } catch {}; onDismiss?.(); }}
          sx={{ width: 44, height: 44, mr: -2 }}
        >
          <X size={16} strokeWidth={1.5} aria-hidden />
        </IconButton>
      </Box>
    </Box>
  );
}