// The app frame (DESIGN.md §4.1 + the responsive rules).
//   desk   ≥ 1024   sky backdrop with diagonal lines → dark frame (inset 24, radius 40, padding 14)
//                    → 108px rail → white panel (radius 30), content max 1760 centred.
//   hybrid 600–1023  a slim 72px dark icon rail on the left, white page, no frame.
//   phone  < 600     white page, dark pill tab bar at the bottom (hidden on task screens).
// One DOM tree for all three so crossing a breakpoint (rotation, split screen) never remounts the page.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Tooltip from "@mui/material/Tooltip";
import { LogOut } from "lucide-react";
import markK from "../assets/mark-k.png";
import InstallSheet from "./InstallSheet";
import { Icon } from "./bits";
import { activeItem, hrefFor, railFor, tabsFor } from "../nav";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";

const FrameContext = createContext({ role: null, unread: 0, refreshUnread: () => {}, scroller: () => window });
export const useFrame = () => useContext(FrameContext);

export const MAIN_ID = "main";

function SkipLink() {
  return (
    <Box
      component="a"
      href={`#${MAIN_ID}`}
      sx={(t) => ({
        position: "fixed",
        top: 8,
        left: 8,
        zIndex: t.zIndex.tooltip,
        px: 4,
        height: 44,
        display: "inline-flex",
        alignItems: "center",
        borderRadius: 999,
        bgcolor: "ink",
        color: "paper",
        textDecoration: "none",
        fontWeight: 600,
        fontSize: 14,
        transform: "translateY(-200%)",
        "&:focus-visible": { transform: "none" },
      })}
    >
      Skip to content
    </Box>
  );
}

function Backdrop() {
  return (
    <Box aria-hidden sx={{ display: { xs: "none", lg: "block" }, position: "fixed", inset: 0, bgcolor: "sky", zIndex: 0 }}>
      <Box component="svg" sx={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} viewBox="0 0 1440 900" preserveAspectRatio="none" stroke="currentColor" strokeWidth="1.5" color="skyLine">
        <line x1="-50" y1="200" x2="900" y2="-40" vectorEffect="non-scaling-stroke" />
        <line x1="700" y1="940" x2="1480" y2="300" vectorEffect="non-scaling-stroke" />
        <line x1="1100" y1="-20" x2="1500" y2="900" vectorEffect="non-scaling-stroke" />
      </Box>
    </Box>
  );
}

function RailLink({ item, role, active, dense }) {
  return (
    <Tooltip title={item.label} placement="right">
      <ButtonBase
        component={Link}
        to={hrefFor(role, item.path)}
        aria-label={item.label}
        aria-current={active ? "page" : undefined}
        sx={(t) => ({
          position: "relative",
          flex: "none",
          width: 44,
          height: 44,
          borderRadius: "50%",
          display: "grid",
          placeItems: "center",
          color: active ? "paper" : "railIcon",
          "&:hover": { color: "paper" },
          "&:focus-visible": { outline: `2px solid ${t.colors.paper}`, outlineOffset: 2 },
          // Hybrid rail: active = butter circle (as on the phone tab bar).
          [t.breakpoints.between("sm", "lg")]: active ? { bgcolor: "butter", color: "ink", "&:hover": { color: "ink" } } : {},
          // Desktop rail: active = white icon + a 3px white bar on the left edge of the rail.
          [t.breakpoints.up("lg")]: active
            ? { "&::before": { content: '""', position: "absolute", left: -26, top: "50%", width: 3, height: dense ? 26 : 28, mt: dense ? "-13px" : "-14px", borderRadius: 2, bgcolor: "paper" } }
            : {},
        })}
      >
        <Icon as={item.icon} size={dense ? 22 : 24} />
      </ButtonBase>
    </Tooltip>
  );
}

function Rail({ role, current }) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const items = railFor(role);
  const dense = items.length > 6;
  return (
    <Box
      component="nav"
      aria-label="Main"
      sx={(t) => ({
        display: { xs: "none", sm: "flex" },
        flexDirection: "column",
        alignItems: "center",
        bgcolor: "ink2",
        zIndex: 2,
        // hybrid: fixed slim rail, flush left
        [t.breakpoints.between("sm", "lg")]: {
          position: "fixed",
          left: 0,
          top: 0,
          bottom: 0,
          width: `calc(${t.frame.railHybrid}px + env(safe-area-inset-left))`,
          pl: "env(safe-area-inset-left)",
          pt: "max(16px, env(safe-area-inset-top))",
          pb: "max(16px, env(safe-area-inset-bottom))",
        },
        // desk: inside the dark frame
        [t.breakpoints.up("lg")]: { width: t.frame.rail, flex: "none", pt: 3.5, pb: 6 },
      })}
    >
      <Box
        component={Link}
        to={hrefFor(role, "")}
        aria-label="Calibo Attendance, home"
        sx={{
          flex: "none",
          width: { sm: 48, lg: 62 },
          height: { sm: 48, lg: 62 },
          borderRadius: { sm: "14px", lg: "18px" },
          bgcolor: "butter",
          display: "grid",
          placeItems: "center",
          "& img": { width: { sm: 26, lg: 34 } },
        }}
      >
        <Box component="img" src={markK} alt="" />
      </Box>
      <Box
        sx={{
          mt: { sm: "clamp(12px, 4vh, 32px)", lg: dense ? "clamp(16px, 5vh, 44px)" : "clamp(20px, 8vh, 70px)" },
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: { sm: "clamp(4px, 1.6vh, 14px)", lg: dense ? "clamp(2px, 1.4vh, 14px)" : "clamp(6px, 2.4vh, 22px)" },
          minHeight: 0,
          overflowY: "auto",
          overflowX: "visible",
          scrollbarWidth: "none",
          // room for the desktop active bar that sits left of the icons
          px: { lg: 8 },
          mx: { lg: -8 },
          py: 1,
        }}
      >
        {items.map((item) => (
          <RailLink key={item.path} item={item} role={role} active={current?.path === item.path} dense={dense} />
        ))}
      </Box>
      <Box sx={{ mt: "auto", pt: 2 }}>
        <Tooltip title="Sign out" placement="right">
          <ButtonBase
            aria-label="Sign out"
            onClick={() => {
              logout();
              navigate("/login", { replace: true });
            }}
            sx={(t) => ({
              width: 44,
              height: 44,
              borderRadius: "50%",
              color: "railIcon",
              "&:hover": { color: "paper" },
              "&:focus-visible": { outline: `2px solid ${t.colors.paper}`, outlineOffset: 2 },
            })}
          >
            <Icon as={LogOut} size={24} />
          </ButtonBase>
        </Tooltip>
      </Box>
    </Box>
  );
}

function TabBar({ role, current }) {
  return (
    <Box
      component="nav"
      aria-label="Main"
      sx={(t) => ({
        display: { xs: "flex", sm: "none" },
        position: "fixed",
        left: `calc(${t.frame.tabSide}px + env(safe-area-inset-left))`,
        right: `calc(${t.frame.tabSide}px + env(safe-area-inset-right))`,
        bottom: `calc(${t.frame.tabBottom}px + env(safe-area-inset-bottom))`,
        height: t.frame.tabBar,
        borderRadius: 999,
        bgcolor: "ink2",
        alignItems: "center",
        justifyContent: "space-around",
        px: 2.5,
        zIndex: t.zIndex.appBar,
        boxShadow: "0 12px 30px -12px rgba(18,18,18,.35)",
      })}
    >
      {tabsFor(role).map((item) => {
        const active = current?.path === item.path;
        return (
          <ButtonBase
            key={item.path}
            component={Link}
            to={hrefFor(role, item.path)}
            aria-label={item.tabLabel || item.label}
            aria-current={active ? "page" : undefined}
            sx={(t) => ({
              width: 52,
              height: 52,
              borderRadius: "50%",
              display: "grid",
              placeItems: "center",
              bgcolor: active ? "butter" : "transparent",
              color: active ? "ink" : "railIcon",
              "&:focus-visible": { outline: `2px solid ${t.colors.paper}`, outlineOffset: 2 },
              "@media (prefers-reduced-motion: no-preference)": { transition: `background-color 160ms ${t.transitions.easing.easeOut}` },
            })}
          >
            <Icon as={item.icon} size={22} />
          </ButtonBase>
        );
      })}
    </Box>
  );
}

function useUnread(pathname) {
  const [n, setN] = useState(0);
  const refresh = useCallback(() => {
    api("/api/notifications/unread-count")
      .then((r) => setN(r.unread))
      .catch(() => {});
  }, []);
  useEffect(refresh, [pathname, refresh]);
  return [n, refresh];
}

/**
 * Task screens (`task` on the page, e.g. roll call) hide the phone tab bar so nothing is mis-tapped
 * mid-task; the page shows its own back button.
 */
const TaskContext = createContext(() => {});
export function useTaskScreen(on = true) {
  const set = useContext(TaskContext);
  useEffect(() => {
    set(on);
    return () => set(false);
  }, [on, set]);
}

export default function AppFrame({ role }) {
  const { pathname } = useLocation();
  const current = activeItem(role, pathname);
  const [unread, refreshUnread] = useUnread(pathname);
  const [task, setTask] = useState(false);
  const panel = useRef(null);
  // The desk panel scrolls inside the frame; phone and hybrid scroll the window.
  const scroller = useCallback(() => (panel.current && panel.current.scrollHeight > panel.current.clientHeight && getComputedStyle(panel.current).overflowY === "auto" ? panel.current : window), []);

  useEffect(() => {
    window.scrollTo(0, 0);
    panel.current?.scrollTo?.(0, 0);
  }, [pathname]);

  const ctx = useMemo(() => ({ role, unread, refreshUnread, scroller }), [role, unread, refreshUnread, scroller]);

  return (
    <FrameContext.Provider value={ctx}>
      <TaskContext.Provider value={setTask}>
        <SkipLink />
        <Backdrop />
        <Box
          sx={(t) => ({
            minHeight: "100dvh",
            bgcolor: "paper",
            [t.breakpoints.between("sm", "lg")]: { pl: `calc(${t.frame.railHybrid}px + env(safe-area-inset-left))` },
            [t.breakpoints.up("lg")]: {
              position: "fixed",
              inset: t.frame.inset,
              minHeight: 0,
              zIndex: 1,
              display: "flex",
              bgcolor: "ink2",
              borderRadius: `${t.radii.frame}px`,
              p: `${t.frame.pad}px`,
            },
          })}
        >
          <Rail role={role} current={current} />
          <Box
            ref={panel}
            component="main"
            id={MAIN_ID}
            tabIndex={-1}
            sx={(t) => ({
              outline: "none",
              minWidth: 0,
              bgcolor: "paper",
              overflowX: "clip",
              // phone: 20px sides, room for the tab bar (or a pinned submit bar) at the bottom
              px: `max(${t.frame.edgePhone}px, env(safe-area-inset-left), env(safe-area-inset-right))`,
              pt: "max(20px, env(safe-area-inset-top))",
              pb: task ? 8 : t.frame.clearTabs,
              [t.breakpoints.between("sm", "lg")]: {
                px: `clamp(24px, 4vw, ${t.frame.edgeHybrid + 8}px)`,
                pr: `max(clamp(24px, 4vw, 40px), env(safe-area-inset-right))`,
                pt: "max(28px, env(safe-area-inset-top))",
                pb: 10,
              },
              [t.breakpoints.up("lg")]: {
                flex: 1,
                borderRadius: `${t.radii.panel}px`,
                overflowY: "auto",
                overflowX: "hidden",
                px: "clamp(28px, 3.3vw, 48px)",
                pt: "clamp(28px, 4.4vh, 40px)",
                pb: 10,
              },
            })}
          >
            <Box sx={{ maxWidth: (t) => t.frame.contentMax, mx: "auto", minWidth: 0, containerType: "inline-size", containerName: "page" }}>
              <Outlet />
            </Box>
          </Box>
        </Box>
        {!task && <TabBar role={role} current={current} />}
        <InstallSheet />
      </TaskContext.Provider>
    </FrameContext.Provider>
  );
}
