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
import { Fragment, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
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
import { activeItem, hrefFor, menuFor, railFor, tabsFor } from "../nav";
import Sheet from "./Sheet";
import { touchArea } from "../theme";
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
        borderRadius: "14px",
        display: "flex",
        alignItems: "center",
        justifyContent: "flex-start",
        gap: 3,
        // icon centred in the collapsed rail: (68 - 2*12 padding - 20 icon) / 2 = 12
        pl: "12px",
        pr: 3,
        overflow: "hidden",
        whiteSpace: "nowrap",
        color: active ? "ink" : "onDark",
        bgcolor: active ? "butter" : "transparent",
        fontSize: 14,
        fontWeight: active ? 600 : 500,
        "&:hover": { color: active ? "ink" : "paper", bgcolor: active ? "butter" : "rgba(255,255,255,.06)" },
        "&:focus-visible": { outline: `2px solid ${t.colors.paper}`, outlineOffset: 2 },
        "@media (prefers-reduced-motion: no-preference)": { transition: `background-color ${t.frame.sideMs}ms ${t.transitions.easing.easeOut}, color ${t.frame.sideMs}ms` },
      })}
    >
      <Icon as={item.icon} size={20} />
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

/** Small uppercase group label ("ACADEMY"); a thin rule when the rail is collapsed. */
function GroupLabel({ children, open }) {
  return (
    <Box aria-hidden sx={{ flex: "none", height: 30, display: "flex", alignItems: "flex-end", pb: 1.5, pl: "12px", mt: 1.5 }}>
      {open ? (
        <Box component="span" sx={{ fontSize: 11, fontWeight: 500, letterSpacing: ".06em", textTransform: "uppercase", color: "muted", whiteSpace: "nowrap" }}>
          {children}
        </Box>
      ) : (
        <Box sx={{ width: 20, height: "1px", bgcolor: "rgba(255,255,255,.14)", mb: 1 }} />
      )}
    </Box>
  );
}

/** Floating dark rail (the mockup): 16px in from the window, 26px corners, brand row, groups, cream active pill. */
function Sidebar({ role, current, side, reserve, animate }) {
  const { open, desk, toggle, close } = side;
  const items = railFor(role);
  return (
    <>
      {/* Tablet: the expanded rail floats over the page; tap outside to close. */}
      {!desk && open && <Box aria-hidden onClick={close} sx={{ display: { xs: "none", sm: "block", lg: "none" }, position: "fixed", inset: 0, bgcolor: "scrim", zIndex: (t) => t.zIndex.drawer - 1 }} />}
      {/* The column the page flows around: inset + rail width on laptops, inset + collapsed rail on tablets. */}
      <Box
        sx={(t) => ({
          display: { xs: "none", sm: "block" },
          position: "sticky",
          top: 0,
          alignSelf: "flex-start",
          flex: "none",
          height: "100dvh",
          zIndex: t.zIndex.drawer,
          width: `calc(${reserve + t.frame.railInset}px + env(safe-area-inset-left))`,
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
            left: `calc(${t.frame.railInset}px + env(safe-area-inset-left))`,
            top: `max(${t.frame.railInset}px, env(safe-area-inset-top))`,
            bottom: `max(${t.frame.railInset}px, env(safe-area-inset-bottom))`,
            width: open ? t.frame.sideOpen : t.frame.side,
            bgcolor: "ink2",
            borderRadius: `${t.frame.railRadius}px`,
            px: "12px",
            pt: "18px",
            pb: "16px",
            overflow: "hidden",
            ...sideTransition(t, animate),
          })}
        >
          {/* Brand row: the cream mark sits on the icons' centre line (12px rail padding + 22px). */}
          <Box sx={{ display: "flex", alignItems: "center", gap: 2.5, height: 44, flex: "none", flexWrap: open ? "nowrap" : "wrap" }}>
            <Box
              component={Link}
              to={hrefFor(role, "")}
              aria-label="Calibo Attendance, home"
              sx={(t) => ({ flex: "none", width: 44, height: 44, borderRadius: "13px", bgcolor: "butter", display: "grid", placeItems: "center", "&:focus-visible": { outline: `2px solid ${t.colors.paper}`, outlineOffset: 2 } })}
            >
              <Box component="img" src={markK} alt="" sx={{ width: 24, height: "auto", display: "block" }} />
            </Box>
            <Box
              component="span"
              aria-hidden
              sx={(t) => ({
                flex: 1,
                color: "paper",
                fontWeight: 700,
                fontSize: 17,
                letterSpacing: "-0.02em",
                whiteSpace: "nowrap",
                display: open ? "block" : "none",
                "@media (prefers-reduced-motion: no-preference)": { transition: `opacity ${t.frame.sideMs}ms` },
              })}
            >
              Calibo
            </Box>
            {open && <Collapse open={open} toggle={toggle} />}
          </Box>
          {!open && <Box sx={{ mt: 3, flex: "none" }}><Collapse open={open} toggle={toggle} /></Box>}
          <Box
            sx={{
              mt: 4,
              display: "flex",
              flexDirection: "column",
              gap: "2px",
              minHeight: 0,
              overflowY: "auto",
              overflowX: "hidden",
              scrollbarWidth: "none",
            }}
          >
            {items.map((item) => (
              <Fragment key={item.path}>
                {item.group && <GroupLabel open={open}>{item.group}</GroupLabel>}
                <SideLink item={item} role={role} active={current?.path === item.path} open={open} onNavigate={desk ? undefined : close} />
              </Fragment>
            ))}
          </Box>
        </Box>
      </Box>
    </>
  );
}

/** The square collapse / expand button in the brand row. */
function Collapse({ open, toggle }) {
  return (
    <Tooltip title={open ? "Collapse sidebar" : "Expand sidebar"} placement="right">
      <ButtonBase
        onClick={toggle}
        aria-label={open ? "Collapse sidebar" : "Expand sidebar"}
        aria-expanded={open}
        sx={(t) => ({
          flex: "none",
          width: open ? 30 : 44,
          height: open ? 30 : 36,
          borderRadius: "9px",
          display: "grid",
          placeItems: "center",
          color: "onDark",
          bgcolor: "rgba(255,255,255,.08)",
          "&:hover": { color: "paper", bgcolor: "rgba(255,255,255,.14)" },
          "&:focus-visible": { outline: `2px solid ${t.colors.paper}`, outlineOffset: 2 },
          ...touchArea,
        })}
      >
        <Icon as={open ? PanelLeftClose : PanelLeftOpen} size={16} />
      </ButtonBase>
    </Tooltip>
  );
}

/** Phone "More": every page of the role in one sheet (admin's 4th tab). */
function MoreSheet({ role, open, onClose, current }) {
  return (
    <Sheet open={open} onClose={onClose} title="All pages">
      <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "flex", flexDirection: "column", gap: 1 }}>
        {menuFor(role).map((item) => {
          const active = current?.path === item.path;
          return (
            <Box component="li" key={item.path}>
              <ButtonBase
                component={Link}
                to={hrefFor(role, item.path)}
                onClick={onClose}
                aria-current={active ? "page" : undefined}
                sx={(t) => ({
                  width: "100%",
                  minHeight: 48,
                  px: 3.5,
                  borderRadius: "14px",
                  justifyContent: "flex-start",
                  gap: 3.5,
                  fontSize: 15,
                  fontWeight: 600,
                  bgcolor: active ? "butter" : "transparent",
                  "&:hover": { bgcolor: active ? "butter" : "well" },
                  "&:focus-visible": { outline: `2px solid ${t.colors.ink}`, outlineOffset: 2 },
                })}
              >
                <Icon as={item.icon} size={20} />
                {item.label}
              </ButtonBase>
            </Box>
          );
        })}
      </Box>
    </Sheet>
  );
}

function TabBar({ role, current }) {
  const [more, setMore] = useState(false);
  const tabs = tabsFor(role);
  const { pathname } = useLocation();
  useEffect(() => setMore(false), [pathname]);
  // A page that isn't one of the tabs lights up "More" (admin).
  const moreActive = tabs.some((i) => i.more) && !tabs.some((i) => !i.more && i.path === current?.path);
  return (
    <>
      {/* Phone: a white fade under the floating bar, so whatever scrolls behind it fades out instead
          of looking cut off. Content still ends above the bar (main's bottom padding). */}
      <Box
        aria-hidden
        sx={(t) => ({
          display: { xs: "block", sm: "none" },
          position: "fixed",
          left: 0,
          right: 0,
          bottom: 0,
          height: `calc(${t.frame.tabBar + t.frame.tabBottom + 28}px + env(safe-area-inset-bottom))`,
          background: `linear-gradient(rgba(255,255,255,0), ${t.colors.paper} 62%)`,
          zIndex: t.zIndex.appBar - 1,
          pointerEvents: "none",
        })}
      />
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
        {tabs.map((item) => {
          const active = item.more ? moreActive : current?.path === item.path;
          const tabSx = (t) => ({
            width: 52,
            height: 52,
            borderRadius: "50%",
            display: "grid",
            placeItems: "center",
            bgcolor: active ? "butter" : "transparent",
            color: active ? "ink" : "railIcon",
            "&:focus-visible": { outline: `2px solid ${t.colors.paper}`, outlineOffset: 2 },
            "@media (prefers-reduced-motion: no-preference)": { transition: `background-color 160ms ${t.transitions.easing.easeOut}` },
          });
          return item.more ? (
            <ButtonBase key={item.path} onClick={() => setMore(true)} aria-label="More: all pages" aria-haspopup="dialog" aria-expanded={more} sx={tabSx}>
              <Icon as={item.icon} size={22} />
            </ButtonBase>
          ) : (
            <ButtonBase key={item.path} component={Link} to={hrefFor(role, item.path)} aria-label={item.tabLabel || item.label} aria-current={active ? "page" : undefined} sx={tabSx}>
              <Icon as={item.icon} size={22} />
            </ButtonBase>
          );
        })}
      </Box>
      {tabs.some((i) => i.more) && <MoreSheet role={role} open={more} onClose={() => setMore(false)} current={current} />}
    </>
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

export default function AppFrame({ role, children }) {
  const { pathname } = useLocation();
  const current = activeItem(role, pathname);
  const [unread, refreshUnread] = useUnread(pathname);
  const [task, setTask] = useState(false);
  const side = useSidebar();
  const t = useTheme();
  // Width the page gives the rail: tablets always reserve the collapsed width (expanded floats over).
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
    document.documentElement.style.setProperty("--side-w", `${sideW + t.frame.railInset}px`);
  }, [sideW, t.frame.railInset]);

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
            // a pinned SubmitBar is ~76px tall 16px off the bottom, with a fade above it
            pb: task ? "calc(128px + env(safe-area-inset-bottom))" : t.frame.clearTabs,
            [t.breakpoints.up("sm")]: {
              px: "clamp(24px, 3.3vw, 44px)",
              pr: "max(clamp(24px, 3.3vw, 48px), env(safe-area-inset-right))",
              pt: "max(clamp(24px, 4vh, 40px), env(safe-area-inset-top))",
              pb: 10,
            },
          })}
        >
          <Box sx={{ maxWidth: (t) => t.frame.contentMax, mx: "auto", minWidth: 0, containerType: "inline-size", containerName: "page" }}>
            {children ?? <Outlet />}
          </Box>
        </Box>
        </Box>
        {!task && <TabBar role={role} current={current} />}
        <InstallSheet />
      </TaskContext.Provider>
    </FrameContext.Provider>
  );
}
