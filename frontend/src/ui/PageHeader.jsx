// The header row of every signed-in screen (DESIGN.md §4.1 "Header row").
//   desk:  page title (36/800) + optional dropdown pills | search? · bell · avatar pill (initials + name + ⌄)
//   phone: page title (28/800) | bell · initials circle. With `back`: ‹ circle · centred title · action.
// Search only exists where there is a table to filter (`search` prop); it filters that table.
import { useEffect, useId, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Divider from "@mui/material/Divider";
import InputBase from "@mui/material/InputBase";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Typography from "@mui/material/Typography";
import { Bell, ChevronDown, ChevronLeft, KeyRound, LogOut, Search, UserRound, X } from "lucide-react";
import { CircleButton, Icon, Initials } from "./bits";
import { useFrame } from "./AppFrame";
import { useMode } from "./useMode";
import { ROLE_LABEL, ROLES } from "../nav";
import { useAuth } from "../lib/auth";
import { devSignIn } from "../lib/devRole";

/** "Sravani Gutta" → "Sravani G."; a role account keeps its word: "Academy Admin" → "Academy admin". */
export const shortName = (full = "") => {
  const w = full.trim().split(/\s+/).filter(Boolean);
  if (w.length > 1 && /^admin$/i.test(w[w.length - 1])) return `${w.slice(0, -1).join(" ")} admin`;
  return w.length > 1 ? `${w[0]} ${w[w.length - 1][0]}.` : w[0] || "";
};

function AccountMenu({ role, compact }) {
  const { user, login, logout } = useAuth();
  const navigate = useNavigate();
  const [anchor, setAnchor] = useState(null);
  const id = useId();
  if (!user) return null;
  const close = () => setAnchor(null);
  const name = shortName(user.full_name);
  return (
    <>
      <ButtonBase
        onClick={(e) => setAnchor(e.currentTarget)}
        aria-haspopup="menu"
        aria-expanded={anchor ? "true" : undefined}
        aria-controls={anchor ? id : undefined}
        aria-label={`Account: ${user.full_name}`}
        sx={(t) => ({
          height: compact ? { xs: 40, lg: 44 } : 52,
          minWidth: compact ? { xs: 40, lg: 44 } : 0,
          borderRadius: 999,
          bgcolor: compact ? "transparent" : "stone",
          display: "inline-flex",
          alignItems: "center",
          gap: 2.5,
          pl: compact ? 0 : 1.5,
          pr: compact ? 0 : 3.5,
          fontSize: 14,
          fontWeight: 600,
          flex: "none",
          "@media (pointer: coarse)": { minHeight: 44, minWidth: 44 },
          "&:hover": { bgcolor: compact ? "transparent" : "stoneHover" },
          "&:focus-visible": { outline: `2px solid ${t.colors.ink}`, outlineOffset: 2 },
        })}
      >
        <Initials name={user.full_name} size={compact ? 40 : 40} />
        {!compact && (
          <>
            <Box component="span" sx={{ whiteSpace: "nowrap", maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis" }}>
              {name}
              {role === "admin" && !/admin/i.test(name) ? " · Admin" : ""}
            </Box>
            <Icon as={ChevronDown} size={16} />
          </>
        )}
      </ButtonBase>
      <Menu
        id={id}
        anchorEl={anchor}
        open={Boolean(anchor)}
        onClose={close}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{ paper: { sx: { minWidth: 230 } } }}
      >
        <Box sx={{ px: 3, py: 2 }}>
          <Typography variant="subtitle1">{user.full_name}</Typography>
          <Typography variant="caption">{ROLE_LABEL[role]}</Typography>
        </Box>
        <Divider sx={{ my: 1 }} />
        <MenuItem component={Link} to={`/${role}/profile`} onClick={close}>
          <Icon as={UserRound} size={18} />
          Profile
        </MenuItem>
        <MenuItem component={Link} to="/account/password" onClick={close}>
          <Icon as={KeyRound} size={18} />
          Change password
        </MenuItem>
        <MenuItem
          onClick={() => {
            close();
            logout();
            navigate("/login", { replace: true });
          }}
        >
          <Icon as={LogOut} size={18} />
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

function BellButton({ role }) {
  const { unread } = useFrame();
  return (
    <CircleButton
      icon={Bell}
      to={`/${role}/notifications`}
      label={unread ? `Notifications, ${unread} unread` : "Notifications"}
      dot={unread > 0}
    />
  );
}

/** Search that filters the screen's table: a circle that opens into a field. */
function SearchBox({ search, mode, startOpen, onClose }) {
  const [open, setOpen] = useState(Boolean(startOpen || search.value));
  const input = useRef(null);
  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);
  if (!open)
    return <CircleButton icon={Search} label={search.label || "Search"} onClick={() => setOpen(true)} />;
  return (
    <Box
      role="search"
      sx={(t) => ({
        height: { xs: 40, lg: 44 },
        width: mode === "phone" ? "100%" : "clamp(180px, 22vw, 280px)",
        borderRadius: 999,
        bgcolor: "stone",
        display: "flex",
        alignItems: "center",
        gap: 2,
        pl: 3.5,
        pr: 1,
        "&:focus-within": { outline: `2px solid ${t.colors.ink}`, outlineOffset: 1 },
      })}
    >
      <Icon as={Search} size={18} />
      <InputBase
        inputRef={input}
        value={search.value}
        onChange={(e) => search.onChange(e.target.value)}
        placeholder={search.placeholder || "Search"}
        inputProps={{ "aria-label": search.label || "Search" }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            search.onChange("");
            setOpen(false);
            onClose?.();
          }
        }}
        sx={{ flex: 1, fontSize: { xs: 16, sm: 14 }, fontWeight: 500, minWidth: 0 }}
      />
      <CircleButton
        icon={X}
        size={32}
        tone="transparent"
        label="Clear search"
        onClick={() => {
          search.onChange("");
          setOpen(false);
          onClose?.();
        }}
      />
    </Box>
  );
}

/**
 * title: the page title. pills: dropdown pills next to the title (desk/hybrid) or under it (phone).
 * back: a path (or true for history back) → phone shows ‹ circle + centred title.
 * search: {value, onChange, placeholder, label} → a search circle that filters the table.
 * action: one extra control on the right (e.g. "Apply" on phone).
 */
export default function PageHeader({ title, pills, back, search, action, hideBell, sx }) {
  const { role } = useFrame();
  const mode = useMode();
  const navigate = useNavigate();
  const phone = mode === "phone";
  const [phoneSearch, setPhoneSearch] = useState(Boolean(search?.value));
  const titleEl = (
    <Typography variant="h1" sx={{ minWidth: 0, overflowWrap: "anywhere" }}>
      {title}
    </Typography>
  );

  useEffect(() => {
    if (typeof title === "string") document.title = `${title} · Calibo Attendance`;
  }, [title]);

  if (phone && back) {
    return (
      <Box sx={[{ mb: 3.5 }, ...(Array.isArray(sx) ? sx : [sx])]}>
        <Box sx={{ display: "grid", gridTemplateColumns: "40px 1fr 40px", alignItems: "center", gap: 2, minHeight: 44 }}>
          <CircleButton icon={ChevronLeft} label="Back" {...(back === true ? { onClick: () => navigate(-1) } : { to: back })} />
          <Typography variant="h2" component="h1" sx={{ textAlign: "center", fontSize: 19 }} noWrap>
            {title}
          </Typography>
          <Box sx={{ justifySelf: "end" }}>
            {action || (search && !phoneSearch && <CircleButton icon={Search} label={search.label || "Search"} onClick={() => setPhoneSearch(true)} />)}
          </Box>
        </Box>
        {search && phoneSearch && (
          <Box sx={{ mt: 3 }}>
            <SearchBox search={search} mode="phone" startOpen onClose={() => setPhoneSearch(false)} />
          </Box>
        )}
        {pills && <Box sx={{ display: "flex", gap: 1.5, mt: 3.5, "& > *": { flex: 1, minWidth: 0 } }}>{pills}</Box>}
      </Box>
    );
  }

  return (
    <Box sx={[{ mb: { xs: 5, sm: 6, lg: "clamp(20px, 3.4vh, 30px)" } }, ...(Array.isArray(sx) ? sx : [sx])]}>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 3, minHeight: { xs: 44, lg: 52 } }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap", minWidth: 0 }}>
          {back && !phone && <CircleButton icon={ChevronLeft} label="Back" {...(back === true ? { onClick: () => navigate(-1) } : { to: back })} />}
          {titleEl}
          {pills && !phone && <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap" }}>{pills}</Box>}
        </Box>
        <Box sx={{ display: "flex", alignItems: "center", gap: { xs: 2, lg: 2.5 }, flex: "none" }}>
          {search && !phone && <SearchBox search={search} mode={mode} />}
          {search && phone && <SearchBox key="phone" search={search} mode="compact" />}
          {action}
          {!hideBell && <BellButton role={role} />}
          <AccountMenu role={role} compact={mode !== "desk"} />
        </Box>
      </Box>
      {pills && phone && <Box sx={{ display: "flex", gap: 1.5, mt: 3.5, flexWrap: "wrap", "& > *": { flex: 1, minWidth: 0 } }}>{pills}</Box>}
    </Box>
  );
}
