// App shell.
// Phone (<1024px): top bar + 4-tab bottom nav. Desktop (≥1024px): 232px sidebar on the page ground,
// active item = neutral grey fill, content up to 1200px.
// One tree for both: <main> keeps its position, so crossing 1024px (rotation, zoom) never remounts the page.
import { useEffect, useId, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import AppBar from "@mui/material/AppBar";
import Avatar from "@mui/material/Avatar";
import BottomNavigation from "@mui/material/BottomNavigation";
import BottomNavigationAction from "@mui/material/BottomNavigationAction";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Toolbar from "@mui/material/Toolbar";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useTheme } from "@mui/material/styles";
import Badge from "@mui/material/Badge";
import { Bell, ChevronLeft, Ellipsis, KeyRound, LogOut } from "lucide-react";
import { NAV, ROLE_LABEL, ROLES, activeItem, hiddenItem, hrefFor } from "../nav";
import { devSignIn } from "../lib/devRole";
import { useAuth } from "../lib/auth";
import { api } from "../lib/api";

const MAIN_ID = "main";

function Icon({ as: As, size }) {
  const t = useTheme();
  return <As size={size || t.icon.size} strokeWidth={t.icon.stroke} aria-hidden />;
}

// Plain wordmark. The pen tick is kept for "present" only.
function Brand() {
  return (
    <Box
      component={Link}
      to="/"
      aria-label="Calibo Attendance, home"
      sx={(t) => ({
        display: "inline-flex",
        alignItems: "center",
        minHeight: 44,
        px: 1,
        mx: -1,
        textDecoration: "none",
        color: "text.primary",
        borderRadius: `${t.radius.control}px`,
      })}
    >
      <Typography component="span" variant="h3" sx={{ fontWeight: 600, whiteSpace: "nowrap" }}>
        Calibo
        <Box component="span" sx={{ fontWeight: 400, color: "text.secondary", ml: 1.5 }}>
          Attendance
        </Box>
      </Typography>
    </Box>
  );
}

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
        py: 2.5,
        borderRadius: `${t.radius.control}px`,
        bgcolor: "background.paper",
        color: "text.primary",
        boxShadow: t.tokens.shadowFloat,
        textDecoration: "none",
        fontWeight: 500,
        transform: "translateY(-200%)",
        "&:focus-visible": { transform: "none" },
      })}
    >
      Skip to content
    </Box>
  );
}

const initials = (name) =>
  name
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

function AccountMenu({ role, compact }) {
  const [anchor, setAnchor] = useState(null);
  const navigate = useNavigate();
  const menuId = useId();
  const { user, login, logout } = useAuth();
  const close = () => setAnchor(null);
  if (!user) return null;

  return (
    <>
      <ButtonBase
        onClick={(e) => setAnchor(e.currentTarget)}
        aria-haspopup="menu"
        aria-controls={anchor ? menuId : undefined}
        aria-expanded={anchor ? "true" : undefined}
        aria-label={compact ? `Account: ${user.full_name}` : undefined}
        sx={(t) => ({
          display: "flex",
          alignItems: "center",
          justifyContent: compact ? "center" : "flex-start",
          gap: 3,
          minWidth: 44,
          minHeight: 44,
          px: compact ? 0 : 3,
          py: compact ? 0 : 2,
          width: compact ? 44 : "100%",
          borderRadius: `${t.radius.control}px`,
          textAlign: "left",
          "&:hover": { bgcolor: "action.hover" },
        })}
      >
        <Avatar sx={{ width: 32, height: 32 }}>{initials(user.full_name)}</Avatar>
        {!compact && (
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="body1" sx={{ fontWeight: 600 }} noWrap>
              {user.full_name}
            </Typography>
            <Typography variant="body2" color="text.secondary" noWrap>
              {ROLE_LABEL[role]}
            </Typography>
          </Box>
        )}
      </ButtonBase>
      <Menu
        id={menuId}
        anchorEl={anchor}
        open={Boolean(anchor)}
        onClose={close}
        anchorOrigin={compact ? { vertical: "bottom", horizontal: "right" } : { vertical: "top", horizontal: "left" }}
        transformOrigin={compact ? { vertical: "top", horizontal: "right" } : { vertical: "bottom", horizontal: "left" }}
        slotProps={{ paper: { sx: { minWidth: 220, mt: compact ? 1 : -1 } } }}
      >
        <MenuItem component={Link} to="/account/password" onClick={close}>
          <Icon as={KeyRound} />
          Change password
        </MenuItem>
        <MenuItem
          onClick={() => {
            close();
            logout();
            navigate("/login", { replace: true });
          }}
        >
          <Icon as={LogOut} />
          Sign out
        </MenuItem>
        {import.meta.env.DEV && <Divider sx={{ my: 1 }} />}
        {import.meta.env.DEV &&
          ROLES.map((r) => (
            <MenuItem
              key={r}
              selected={r === role}
              onClick={async () => {
                close();
                await devSignIn(login, r);
                navigate(`/${r}`);
              }}
            >
              Dev: view as {ROLE_LABEL[r].toLowerCase()}
            </MenuItem>
          ))}
      </Menu>
    </>
  );
}

// Unread count, refreshed when the screen changes. A plain dot-less number badge; none at zero.
function useUnread() {
  const { pathname } = useLocation();
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    api("/api/notifications/unread-count")
      .then((r) => live && setN(r.unread))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [pathname]);
  return n;
}

function Bell_({ role }) {
  const n = useUnread();
  return (
    <IconButton
      component={Link}
      to={hrefFor(role, "notifications")}
      aria-label={n ? `Notifications, ${n} unread` : "Notifications"}
      sx={{ width: 44, height: 44, color: "text.primary" }}
    >
      <Badge
        badgeContent={n}
        max={9}
        sx={(t) => ({
          "& .MuiBadge-badge": {
            bgcolor: t.tokens.accent,
            color: t.tokens.text,
            fontSize: 11,
            fontWeight: 600,
            minWidth: 18,
            height: 18,
            px: 1,
            fontVariantNumeric: "tabular-nums",
          },
        })}
      >
        <Icon as={Bell} />
      </Badge>
    </IconButton>
  );
}

function Sidebar({ role, current }) {
  const t = useTheme();
  return (
    <Box
      component="aside"
      sx={{
        width: t.layout.sidebar,
        flexShrink: 0,
        position: "sticky",
        top: 0,
        height: "100dvh",
        display: "flex",
        flexDirection: "column",
        px: 3,
        pt: 5,
        pb: 4,
        overflowY: "auto",
      }}
    >
      <Box sx={{ px: 3, mb: 7 }}>
        <Brand />
      </Box>
      <Box component="nav" aria-label="Main" sx={{ display: "flex", flexDirection: "column", gap: 4 }}>
        {NAV[role].map((group, gi) => (
          <List key={gi} disablePadding sx={{ display: "flex", flexDirection: "column", gap: 0.5 }}>
            {group.map((item) => {
              const active = current === item;
              return (
                <ListItemButton
                  key={item.path}
                  component={Link}
                  to={hrefFor(role, item.path)}
                  selected={active}
                  aria-current={active ? "page" : undefined}
                  sx={{ fontWeight: active ? 500 : 400 }}
                >
                  <ListItemIcon>
                    <Icon as={item.icon} />
                  </ListItemIcon>
                  <Typography variant="body1" sx={{ fontWeight: "inherit" }} noWrap>
                    {item.label}
                  </Typography>
                </ListItemButton>
              );
            })}
          </List>
        ))}
      </Box>
      <Box sx={{ flex: 1, minHeight: 24 }} />
      <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <AccountMenu role={role} />
        </Box>
        <Bell_ role={role} />
      </Box>
    </Box>
  );
}

// Phone top bar. Tab screens show the wordmark; a screen reached from another one shows a way back instead.
function TopBar({ role, child, parent }) {
  return (
    <AppBar>
      <Toolbar sx={{ px: 4, gap: 1, "@media (min-width:0px)": { px: 4 } }}>
        {child ? (
          <>
            <IconButton
              component={Link}
              to={hrefFor(role, parent.path)}
              aria-label={`Back to ${parent.label}`}
              sx={{ ml: -2.5, width: 44, height: 44, color: "text.primary" }}
            >
              <Icon as={ChevronLeft} size={22} />
            </IconButton>
            <Typography variant="h3" component="p" sx={{ fontWeight: 600 }} noWrap>
              {child.label}
            </Typography>
          </>
        ) : (
          <Brand />
        )}
        <Box sx={{ flex: 1 }} />
        <Bell_ role={role} />
        <AccountMenu role={role} compact />
      </Toolbar>
    </AppBar>
  );
}

function BottomTabs({ role, current }) {
  const items = NAV[role].flat();
  const tabs = items.filter((i) => i.tab);
  const hasMore = items.length > tabs.length;
  const { pathname } = useLocation();
  const onMore = pathname === `/${role}/more`;
  const value = onMore || (current && !current.tab) ? "more" : (current?.path ?? false);

  return (
    <Box
      component="nav"
      aria-label="Main"
      sx={(t) => ({
        position: "fixed",
        insetInline: 0,
        bottom: 0,
        zIndex: t.zIndex.appBar,
        bgcolor: "background.paper",
        pb: "env(safe-area-inset-bottom)",
      })}
    >
      <BottomNavigation showLabels value={value} component="div">
        {tabs.map((item) => (
          <BottomNavigationAction
            key={item.path}
            value={item.path}
            label={item.label}
            icon={<Icon as={item.icon} />}
            component={Link}
            to={hrefFor(role, item.path)}
            aria-current={value === item.path ? "page" : undefined}
          />
        ))}
        {hasMore && (
          <BottomNavigationAction
            value="more"
            label="More"
            icon={<Icon as={Ellipsis} />}
            component={Link}
            to={`/${role}/more`}
            aria-current={value === "more" ? "page" : undefined}
          />
        )}
      </BottomNavigation>
    </Box>
  );
}

export default function AppShell({ role }) {
  const t = useTheme();
  const desktop = useMediaQuery(t.breakpoints.up("lg"), { noSsr: true });
  const { pathname } = useLocation();
  const current = activeItem(role, pathname);
  const child = hiddenItem(role, pathname);
  // Task screens (roll call) take the whole phone screen: no tab bar to mis-tap mid-task.
  const showTabs = !desktop && !child;

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <Box sx={{ display: "flex", minHeight: "100dvh" }}>
      <SkipLink />
      {desktop && <Sidebar role={role} current={current} />}
      <Box sx={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
        {!desktop && <TopBar role={role} child={child} parent={current} />}
        <Box
          component="main"
          id={MAIN_ID}
          tabIndex={-1}
          sx={{
            flex: 1,
            outline: "none",
            px: { xs: 4, lg: 8 },
            pt: { xs: 6, lg: 10 },
            pb: showTabs ? `calc(${t.layout.bottomNav + 32}px + env(safe-area-inset-bottom))` : { xs: 8, lg: 12 },
          }}
        >
          <Box sx={{ maxWidth: t.layout.contentMax }}>
            <Outlet />
          </Box>
        </Box>
      </Box>
      {showTabs && <BottomTabs role={role} current={current} />}
    </Box>
  );
}
