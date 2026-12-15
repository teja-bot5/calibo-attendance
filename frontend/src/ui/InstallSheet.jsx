// PWA install sheet (V5Install). Phones only, once: a bottom sheet with the app icon, "Add Calibo to
// your home screen", and either the browser's own install (Android / Chrome: beforeinstallprompt) or
// the three Safari steps (iOS has no install API). Never shown when already running as an app.
// "Not now" / "Got it" / installing all remember the answer (localStorage).
import { useEffect, useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import Sheet from "./Sheet";
import { useMode } from "./useMode";
import markK from "../assets/mark-k.png";

const KEY = "calibo.install.done";

// The browser fires beforeinstallprompt once, possibly before the app frame mounts: keep it here.
let deferred = null;
const listeners = new Set();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e;
    listeners.forEach((fn) => fn(e));
  });
}

const standalone = () => window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;
const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const done = () => {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return true;
  }
};
const remember = () => {
  try {
    localStorage.setItem(KEY, "1");
  } catch {
    /* private mode: ask again next time */
  }
};
// Dev only: /any-screen?install=ios|android shows the sheet for screenshots.
const forced = () => (import.meta.env.DEV ? new URLSearchParams(window.location.search).get("install") : null);

/** The app icon: butter square, the Calibo mark (V5Icon). */
export function AppIcon({ size = 72 }) {
  return (
    <Box sx={{ width: size, height: size, borderRadius: `${Math.round(size * 0.24)}px`, bgcolor: "butter", display: "grid", placeItems: "center", flex: "none", boxShadow: "0 6px 16px rgba(0,0,0,.12)" }}>
      <Box component="img" src={markK} alt="" sx={{ width: Math.round(size * 0.55), display: "block" }} />
    </Box>
  );
}

const STEPS = ["Open the Share menu in Safari", "Choose “Add to Home Screen”", "Choose Add"];

export default function InstallSheet() {
  const mode = useMode();
  const [prompt, setPrompt] = useState(deferred);
  const [open, setOpen] = useState(false);
  const kind = forced() || (prompt ? "android" : isIos() ? "ios" : null);

  useEffect(() => {
    const fn = (e) => setPrompt(e);
    listeners.add(fn);
    return () => listeners.delete(fn);
  }, []);

  useEffect(() => {
    if (mode !== "phone" || !kind || (!forced() && (standalone() || done()))) return undefined;
    const t = setTimeout(() => setOpen(true), forced() ? 0 : 2500);
    return () => clearTimeout(t);
  }, [mode, kind]);

  const close = () => {
    remember();
    setOpen(false);
  };
  const install = async () => {
    remember();
    setOpen(false);
    if (!prompt) return;
    prompt.prompt();
    await prompt.userChoice.catch(() => {});
    deferred = null;
    setPrompt(null);
  };

  if (mode !== "phone" || !kind) return null;
  return (
    <Sheet
      open={open}
      onClose={close}
      hideClose
      lead={<AppIcon size={72} />}
      title="Add Calibo to your home screen"
      sub="Opens like an app, straight to today's class"
      actions={
        <>
          <Button variant="contained" size="large" onClick={kind === "ios" ? close : install}>
            {kind === "ios" ? "Got it" : "Install"}
          </Button>
          <Button variant="outlined" size="large" onClick={close}>
            Not now
          </Button>
        </>
      }
    >
      {kind === "ios" && (
        <Box component="ol" sx={(t) => ({ m: 0, p: "4px 16px", listStyle: "none", bgcolor: "well", borderRadius: `${t.radii.banner}px` })}>
          {STEPS.map((s, i) => (
            <Box component="li" key={s} sx={(t) => ({ display: "flex", alignItems: "center", gap: 3, minHeight: 44, fontSize: 14, borderTop: i ? `1px solid ${t.colors.line}` : 0 })}>
              <Box component="span" aria-hidden sx={{ width: 24, height: 24, borderRadius: "50%", bgcolor: "ink", color: "paper", display: "grid", placeItems: "center", fontSize: 12, fontWeight: 700, flex: "none" }}>
                {i + 1}
              </Box>
              <Typography component="span" sx={{ fontSize: 14 }}>
                {s}
              </Typography>
            </Box>
          ))}
        </Box>
      )}
    </Sheet>
  );
}
