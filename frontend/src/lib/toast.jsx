// One toast at a time (DESIGN.md §4.11): an ink2 rounded bar with a mint check circle, the message and
// an optional sky action ("Undo"). Slides up, hides after 4 s. Errors from API writes stay until
// dismissed and carry a warm "!" circle instead of the check.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Slide from "@mui/material/Slide";
import Snackbar from "@mui/material/Snackbar";
import Typography from "@mui/material/Typography";
import { Check, X } from "lucide-react";
import { setErrorHandler } from "./api";

const ToastContext = createContext(() => {});

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);

  const show = useCallback((message, { tone = "info", action } = {}) => {
    setToast({ message, tone, action, key: Date.now() });
  }, []);

  useEffect(() => {
    setErrorHandler((err) => show(err.message, { tone: "error" }));
  }, [show]);

  const close = (_, reason) => {
    if (reason === "clickaway") return;
    setToast(null);
  };
  const error = toast?.tone === "error";

  return (
    <ToastContext.Provider value={show}>
      {children}
      <Snackbar
        key={toast?.key}
        open={Boolean(toast)}
        onClose={close}
        autoHideDuration={error ? null : 4000}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
        slots={{ transition: Slide }}
        slotProps={{ transition: { direction: "up" } }}
        sx={(t) => ({
          [t.breakpoints.down("sm")]: {
            left: "calc(20px + env(safe-area-inset-left))",
            right: "calc(20px + env(safe-area-inset-right))",
            bottom: `calc(${t.frame.tabBar + t.frame.tabBottom + 10}px + env(safe-area-inset-bottom))`,
          },
          [t.breakpoints.up("sm")]: { bottom: 32 },
          [t.breakpoints.up("lg")]: { bottom: 56 },
        })}
      >
        <Box
          role={error ? "alert" : "status"}
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 3,
            width: { xs: "100%", sm: "min(480px, calc(100vw - 64px))" },
            minHeight: 56,
            pl: 4,
            pr: 1.5,
            py: 1.5,
            borderRadius: "18px",
            bgcolor: "ink2",
            color: "paper",
            boxShadow: "0 16px 40px -16px rgba(18,18,18,.45)",
          }}
        >
          <Box aria-hidden sx={{ width: 26, height: 26, borderRadius: "50%", bgcolor: error ? "warnFill" : "mint", color: error ? "warnText" : "ink", display: "grid", placeItems: "center", flex: "none", fontWeight: 800, fontSize: 14 }}>
            {error ? "!" : <Check size={14} strokeWidth={2.4} />}
          </Box>
          <Typography sx={{ flex: 1, fontSize: 13, fontWeight: 500, color: "inherit", py: 1, overflowWrap: "anywhere" }}>{toast?.message}</Typography>
          {toast?.action ? (
            <ButtonBase
              onClick={() => {
                toast.action.onClick();
                setToast(null);
              }}
              sx={{ color: "skyBtn", fontWeight: 700, fontSize: 13, minHeight: 44, px: 2.5, borderRadius: 999 }}
            >
              {toast.action.label}
            </ButtonBase>
          ) : (
            <ButtonBase onClick={close} aria-label="Dismiss" sx={{ width: 44, height: 44, borderRadius: "50%", color: "railIcon", "&:hover": { color: "paper" } }}>
              <X size={18} strokeWidth={1.8} aria-hidden />
            </ButtonBase>
          )}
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
