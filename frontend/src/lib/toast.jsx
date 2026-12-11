// One toast at a time, bottom of the screen (above the phone tab bar). Used for API errors on writes
// and for short confirmations ("Leave approved"). Errors stay until dismissed; confirmations go after 4s.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import Snackbar from "@mui/material/Snackbar";
import Typography from "@mui/material/Typography";
import { X } from "lucide-react";
import { setErrorHandler } from "./api";

const ToastContext = createContext(() => {});

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);

  const show = useCallback((message, { tone = "info" } = {}) => {
    setToast({ message, tone, key: Date.now() });
  }, []);

  useEffect(() => {
    setErrorHandler((err) => show(err.message, { tone: "error" }));
  }, [show]);

  const close = (_, reason) => {
    if (reason === "clickaway") return;
    setToast(null);
  };

  return (
    <ToastContext.Provider value={show}>
      {children}
      <Snackbar
        key={toast?.key}
        open={Boolean(toast)}
        onClose={close}
        autoHideDuration={toast?.tone === "error" ? null : 4000}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
        sx={(t) => ({
          bottom: { xs: `calc(${t.layout.navFootprint + 8}px + env(safe-area-inset-bottom)) !important`, lg: "24px !important" },
        })}
      >
        <Box
          role={toast?.tone === "error" ? "alert" : "status"}
          sx={(t) => ({
            display: "flex",
            alignItems: "center",
            gap: 2,
            minWidth: { xs: "calc(100vw - 32px)", sm: 360 },
            maxWidth: 560,
            pl: 4,
            pr: 1,
            py: 1,
            minHeight: 48,
            borderRadius: `${t.radius.card}px`,
            bgcolor: "text.primary",
            color: "background.paper",
            boxShadow: t.tokens.shadowFloat,
          })}
        >
          {toast?.tone === "error" && (
            <Box component="span" sx={(t) => ({ width: 8, height: 8, borderRadius: "50%", bgcolor: t.tokens.status.absent.tint, flexShrink: 0 })} />
          )}
          <Typography variant="body1" sx={{ flex: 1, py: 1.5, color: "inherit" }}>
            {toast?.message}
          </Typography>
          <IconButton onClick={close} aria-label="Dismiss" sx={(t) => ({ color: "inherit", width: 44, height: 44, "&:hover": { bgcolor: t.tokens.onInkHover, color: "inherit" } })}>
            <X size={18} strokeWidth={1.5} aria-hidden />
          </IconButton>
        </Box>
      </Snackbar>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);

/**
 * Hook wrapper for a write: tracks `busy`, toasts `success` text if given. api() toasts errors.
 * run() never throws: it resolves to { ok: true, data } or { ok: false, error }.
 */
export function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async (fn, success) => {
      setBusy(true);
      try {
        const data = await fn();
        if (success) toast(typeof success === "function" ? success(data) : success);
        return { ok: true, data };
      } catch (error) {
        return { ok: false, error };
      } finally {
        setBusy(false);
      }
    },
    [toast],
  );
  return useMemo(() => ({ busy, run }), [busy, run]);
}
