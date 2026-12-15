// The app shell (the responsive rules in DESIGN.md §5). Full width and height of the window, no frame.
//   ≥ 600   a dark sidebar on the left: collapsed 72px (icons) or expanded 240px (icons + labels).
//           A toggle at the top switches it (200ms width animation); the choice is remembered.
//           The sidebar is a sticky column in the page's own flow, so on laptops the page is laid out
//           beside it and moves with it: it can never sit under the sidebar, whatever the timing.
//           600–1023 always starts collapsed and expands over the page (with a scrim) instead of
//           pushing it, so the page keeps its width.
//   < 600   white page, dark pill tab bar at the bottom (hidden on task screens).
// Sign out lives in the avatar menu (PageHeader), never in the sidebar.
// One DOM tree for every width so crossing a breakpoint (rotation, split screen) never remounts the page.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Tooltip from "@mui/material/Tooltip";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useTheme } from "@mui/material/styles";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import markK from "../assets/mark-k.png";
import InstallSheet from "./InstallSheet";
import { Icon } from "./bits";
import { activeItem, hrefFor, railFor, tabsFor } from "../nav";
import { api } from "../lib/api";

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

const SIDE_KEY = "calibo.sidebar";
const readSide = () => {
  try {
    return localStorage.getItem(SIDE_KEY);
  } catch {
    return null;
  }
};
const writeSide = (v) => {
  try {
    localStorage.setItem(SIDE_KEY, v);
  } catch {
    /* private mode or storage full: the sidebar still works, it just isn't remembered */
  }
};

/** Sidebar state. Desk (≥1024) remembers open/closed; tablets always start collapsed. */
function useSidebar() {
  const t = useTheme();
  const desk = useMediaQuery(t.breakpoints.up("lg"), { noSsr: true });
  const [deskOpen, setDeskOpen] = useState(() => readSide() !== "collapsed");
  const [tabletOpen, setTabletOpen] = useState(false);
  const open = desk ? deskOpen : tabletOpen;
  const toggle = useCallback(() => {
    if (desk) {
      setDeskOpen((o) => {
        writeSide(o ? "collapsed" : "expanded");
        return !o;
      });
    } else setTabletOpen((o) => !o);
  }, [desk]);
  const close = useCallback(() => setTabletOpen(false), []);
  useEffect(() => {
    if (desk || !tabletOpen) return undefined;
    const onKey = (e) => e.key === "Escape" && setTabletOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [desk, tabletOpen]);
  return { open, desk, toggle, close };
}

// No animation when a breakpoint is crossed (resize, rotation, split screen): the sidebar just takes its size.
const sideTransition = (t, animate) =>
  animate ? { "@media (prefers-reduced-motion: no-preference)": { transition: `width ${t.frame.sideMs}ms ${t.transitions.easing.easeOut}` } } : { transition: "none" };

function SideLink({ item, role, active, open, onNavigate }) {
  const link = (
    <ButtonBase
      component={Link}
      to={hrefFor(role, item.path)}
      onClick={onNavigate}
      aria-label={open ? undefined : item.label}
      aria-current={active ? "page" : undefined}
      sx={(t) => ({
        position: "relative",
        flex: "none",
        width: "100%",
        height: 44,
        borderRadius: 999,
        display: "flex",
        alignItems: "center",
        justifyContent: "flex-start",
        gap: 3,
        // icon stays centred in the 72px rail: (72 - 2*12 padding - 24 icon) / 2 = 12
        pl: "12px",
        pr: 3,
        overflow: "hidden",
        whiteSpace: "nowrap",
        color: active ? "ink" : "railIcon",
        bgcolor: active ? "butter" : "transparent",
        fontSize: 14,
        fontWeight: 600,
        "&:hover": { color: active ? "ink" : "paper", bgcolor: active ? "butter" : "rgba(255,255,255,.06)" },
        "&:focus-visible": { outline: `2px solid ${t.colors.paper}`, outlineOffset: 2 },
        "@media (prefers-reduced-motion: no-preference)": { transition: `background-color ${t.frame.sideMs}ms ${t.transitions.easing.easeOut}, color ${t.frame.sideMs}ms` },
      })}
    >
      <Icon as={item.icon} size={22} />
      <Box
        component="span"
        sx={(t) => ({
          opacity: open ? 1 : 0,
          minWidth: 0,
          overflow: "hidden",
          textOverflow: "ellipsis",
          "@media (prefers-reduced-motion: no-preference)": { transition: `opacity ${open ? t.frame.sideMs : 80}ms ${t.transitions.easing.easeOut}` },
        })}
      >
        {item.label}
      </Box>
    </ButtonBase>
  );
  return open ? link : (
    <Tooltip title={item.label} placement="right">
      {link}
    </Tooltip>
  );
}

function Sidebar({ role, current, side, reserve, animate }) {
  const { open, desk, toggle, close } = side;
  const items = railFor(role);
  return (
    <>
      {/* Tablet: the expanded sidebar floats over the page; tap outside to close. */}
      {!desk && open && <Box aria-hidden onClick={close} sx={{ display: { xs: "none", sm: "block", lg: "none" }, position: "fixed", inset: 0, bgcolor: "scrim", zIndex: (t) => t.zIndex.drawer - 1 }} />}
      {/* The column the page flows around: as wide as the sidebar on laptops, 72px on tablets. */}
      <Box
        sx={(t) => ({
          display: { xs: "none", sm: "block" },
          position: "sticky",
          top: 0,
          alignSelf: "flex-start",
          flex: "none",
          height: "100dvh",
          zIndex: t.zIndex.drawer,
          width: `calc(${reserve}px + env(safe-area-inset-left))`,
          ...sideTransition(t, animate),
        })}
      >
      <Box
        component="nav"
        aria-label="Main"
        sx={(t) => ({
          display: "flex",
          flexDirection: "column",
          position: "absolute",
          left: 0,
          top: 0,
          bottom: 0,
          width: `calc(${open ? t.frame.sideOpen : t.frame.side}px + env(safe-area-inset-left))`,
          bgcolor: "ink2",
          pl: "calc(12px + env(safe-area-inset-left))",
          pr: "12px",
          pt: "max(16px, env(safe-area-inset-top))",
          pb: "max(16px, env(safe-area-inset-bottom))",
          overflow: "hidden",
          ...sideTransition(t, animate),
        })}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 2, height: 48, flex: "none" }}>
          <Box
            component={Link}
            to={hrefFor(role, "")}
            aria-label="Calibo Attendance, home"
            sx={{ flex: "none", width: 48, height: 48, borderRadius: "14px", bgcolor: "butter", display: "grid", placeItems: "center", "& img": { width: 26 } }}
          >
            <Box component="img" src={markK} alt="" />
          </Box>
          <Box
            component="span"
            aria-hidden
            sx={(t) => ({
              color: "paper",
              fontWeight: 800,
              fontSize: 16,
              letterSpacing: "-0.02em",
              whiteSpace: "nowrap",
              opacity: open ? 1 : 0,
              "@media (prefers-reduced-motion: no-preference)": { transition: `opacity ${open ? t.frame.sideMs : 80}ms` },
            })}
          >
            Calibo
          </Box>
        </Box>
        <Tooltip title={open ? "" : "Expand sidebar"} placement="right">
          <ButtonBase
            onClick={toggle}
            aria-label={open ? "Collapse sidebar" : "Expand sidebar"}
            aria-expanded={open}
            sx={(t) => ({
              mt: 3,
              flex: "none",
              width: "100%",
              height: 44,
              borderRadius: 999,
              display: "flex",
              justifyContent: "flex-start",
              gap: 3,
              pl: "12px",
              color: "railIcon",
              overflow: "hidden",
              whiteSpace: "nowrap",
              fontSize: 13,
              fontWeight: 600,
              "&:hover": { color: "paper", bgcolor: "rgba(255,255,255,.06)" },
              "&:focus-visible": { outline: `2px solid ${t.colors.paper}`, outlineOffset: 2 },
            })}
          >
            <Icon as={open ? PanelLeftClose : PanelLeftOpen} size={22} />
            <Box component="span" sx={{ opacity: open ? 1 : 0 }}>
              Collapse
            </Box>
          </ButtonBase>
        </Tooltip>
        <Box
          sx={{
            mt: 3,
            pt: 3,
            borderTop: "1px solid rgba(255,255,255,.08)",
            display: "flex",
            flexDirection: "column",
            gap: "clamp(2px, 0.8vh, 8px)",
            minHeight: 0,
            overflowY: "auto",
            overflowX: "hidden",
            scrollbarWidth: "none",
          }}
        >
          {items.map((item) => (
            <SideLink key={item.path} item={item} role={role} active={current?.path === item.path} open={open} onNavigate={desk ? undefined : close} />
          ))}
        </Box>
      </Box>
      </Box>
    </>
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
  const side = useSidebar();
  const t = useTheme();
  // Width the page gives the sidebar: tablets always reserve the collapsed width (expanded floats over).
  const sideW = side.desk && side.open ? t.frame.sideOpen : t.frame.side;
  const scroller = useCallback(() => window, []);
  // Animate only the person's own toggle, not a jump across a breakpoint.
  const lastDesk = useRef(side.desk);
  const animate = lastDesk.current === side.desk;
  useEffect(() => {
    lastDesk.current = side.desk;
  });

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  // Portalled bars (SubmitBar) and side sheets read this to stay clear of the sidebar.
  useEffect(() => {
    document.documentElement.style.setProperty("--side-w", `${sideW}px`);
  }, [sideW]);

  const ctx = useMemo(() => ({ role, unread, refreshUnread, scroller }), [role, unread, refreshUnread, scroller]);

  return (
    <FrameContext.Provider value={ctx}>
      <TaskContext.Provider value={setTask}>
        <SkipLink />
        <Box sx={{ display: { xs: "block", sm: "flex" }, minHeight: "100dvh", bgcolor: "paper" }}>
        <Sidebar role={role} current={current} side={side} reserve={sideW} animate={animate} />
        <Box
          component="main"
          id={MAIN_ID}
          tabIndex={-1}
          sx={(t) => ({
            outline: "none",
            flex: "1 1 0",
            minWidth: 0,
            minHeight: "100dvh",
            bgcolor: "paper",
            overflowX: "clip",
            // phone: 20px sides, room for the tab bar (or a pinned submit bar) at the bottom
            px: `max(${t.frame.edgePhone}px, env(safe-area-inset-left), env(safe-area-inset-right))`,
            pt: "max(20px, env(safe-area-inset-top))",
            pb: task ? 8 : t.frame.clearTabs,
            [t.breakpoints.up("sm")]: {
              px: "clamp(24px, 3.3vw, 48px)",
              pr: "max(clamp(24px, 3.3vw, 48px), env(safe-area-inset-right))",
              pt: "max(clamp(24px, 4vh, 40px), env(safe-area-inset-top))",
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
