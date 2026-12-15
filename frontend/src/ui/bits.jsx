// Small shared pieces of the design: circle buttons, icon squares, initials, status text, dropdown pills,
// section heads. Every size and colour here comes from DESIGN.md §3–4.
import { forwardRef, useId, useRef, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { ArrowUpRight, Check, ChevronDown } from "lucide-react";
import { touchArea } from "../theme";

/** A lucide icon at the design's stroke (1.8, round caps). */
export function Icon({ as: As, size = 20, stroke = 1.8, color, style }) {
  return <As size={size} strokeWidth={stroke} color={color} aria-hidden style={{ flex: "none", ...style }} />;
}

/** 44 (desktop) / 40 (phone) stone circle with an icon. */
export const CircleButton = forwardRef(function CircleButton({ icon, label, onClick, to, dot, size, tone = "stone", sx, ...rest }, ref) {
  const link = to ? { component: RouterLink, to } : {};
  return (
    <IconButton
      ref={ref}
      aria-label={label}
      onClick={onClick}
      {...link}
      {...rest}
      sx={[
        (t) => ({
          width: size || { xs: 40, lg: 44 },
          height: size || { xs: 40, lg: 44 },
          flex: "none",
          bgcolor: tone === "stone" ? "stone" : tone === "outline" ? "paper" : tone,
          border: tone === "outline" ? `1px solid ${t.colors.field}` : 0,
          position: "relative",
          "&:hover": { bgcolor: tone === "outline" ? "well" : "stoneHover" },
          "@media (pointer: coarse)": { minWidth: 44, minHeight: 44 },
        }),
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      <Icon as={icon} size={20} />
      {dot && <Box component="i" aria-hidden sx={{ position: "absolute", top: { xs: 9, lg: 11 }, right: { xs: 11, lg: 13 }, width: 7, height: 7, borderRadius: "50%", bgcolor: "warnBorder" }} />}
    </IconButton>
  );
});

/** Dark 36–40 rounded square with a white line icon: the first cell of a table row. */
export function IconSquare({ icon, size = 40, tone = "ink", sx }) {
  return (
    <Box
      aria-hidden
      sx={[
        {
          width: size,
          height: size,
          borderRadius: "10px",
          bgcolor: tone,
          color: tone === "ink" ? "paper" : "ink",
          display: "grid",
          placeItems: "center",
          flex: "none",
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      <Icon as={icon} size={Math.round(size / 2)} />
    </Box>
  );
}

const AVATAR_FILLS = ["mint", "butter", "lavender", "blue", "stone"];
export const initials = (name = "") =>
  name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("") || "?";
/** A pastel fill fixed by the name, so a person keeps their colour everywhere. */
export const fillFor = (name = "") => AVATAR_FILLS[[...name].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7) % AVATAR_FILLS.length];

export function Initials({ name, size = 34, fill, sx }) {
  return (
    <Box
      aria-hidden
      sx={[
        {
          width: size,
          height: size,
          borderRadius: "50%",
          bgcolor: fill || fillFor(name),
          display: "grid",
          placeItems: "center",
          fontWeight: 700,
          fontSize: size >= 40 ? 14 : 12,
          flex: "none",
          color: "ink",
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {initials(name)}
    </Box>
  );
}

const TONE = { here: "here", late: "lateText", away: "awayText", ink: "ink", warn: "warnText" };
/** Status as coloured text (never chips): Present, Late · 9:41, Absent, Waiting, Approved. Words: theme.js statusLabel. */
export function StatusText({ tone = "ink", children, sx }) {
  return (
    <Typography component="span" sx={[{ color: TONE[tone] || tone, fontWeight: 600, fontSize: 14, whiteSpace: "nowrap" }, ...(Array.isArray(sx) ? sx : [sx])]}>
      {children}
    </Typography>
  );
}

/** Long text that may not fit: one line with an ellipsis and the whole text in a tooltip. */
export function Truncate({ children, title, variant = "body1", sx, ...rest }) {
  const ref = useRef(null);
  const [over, setOver] = useState(false);
  const check = () => {
    const el = ref.current;
    if (el) setOver(el.scrollWidth > el.clientWidth + 1);
  };
  const body = (
    <Typography ref={ref} variant={variant} noWrap onMouseEnter={check} onFocus={check} sx={[{ minWidth: 0 }, ...(Array.isArray(sx) ? sx : [sx])]} {...rest}>
      {children}
    </Typography>
  );
  return over ? (
    <Tooltip title={title || children} placement="top-start">
      {body}
    </Tooltip>
  ) : (
    body
  );
}

/** The design's pill button (36 high, 1px #E3E3E0). `dark` = the ink version ("Mark all present"). */
export const Pill = forwardRef(function Pill({ children, dark, icon, endIcon, sx, height = 36, ...rest }, ref) {
  return (
    <ButtonBase
      ref={ref}
      {...rest}
      sx={[
        (t) => ({
          display: "inline-flex",
          alignItems: "center",
          gap: 1.5,
          height,
          px: 3.5,
          borderRadius: 999,
          border: `1px solid ${dark ? t.colors.ink : t.colors.field}`,
          bgcolor: dark ? "ink" : "paper",
          color: dark ? "paper" : "ink",
          fontSize: 13,
          fontWeight: 500,
          whiteSpace: "nowrap",
          flex: "none",
          ...touchArea,
          "&:hover": { bgcolor: dark ? "inkHover" : "well" },
          "&.Mui-disabled": { opacity: 0.5 },
          "@media (prefers-reduced-motion: no-preference)": { transition: `transform 120ms ${t.transitions.easing.easeOut}`, "&:active": { transform: "scale(.97)" } },
        }),
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {icon && <Icon as={icon} size={14} />}
      {children}
      {endIcon && <Icon as={endIcon} size={14} />}
    </ButtonBase>
  );
});

/**
 * Dropdown pill ("This week ⌄", "GenAI · B07 ⌄"): a pill that opens a menu.
 * options: [{value, label}]. `stretch` fills its row (phone filters).
 */
export function DropdownPill({ value, options, onChange, label, stretch, sx, height }) {
  const [anchor, setAnchor] = useState(null);
  const id = useId();
  const current = options.find((o) => String(o.value) === String(value)) || options[0];
  return (
    <>
      <Pill
        onClick={(e) => setAnchor(e.currentTarget)}
        endIcon={ChevronDown}
        aria-haspopup="listbox"
        aria-expanded={anchor ? "true" : undefined}
        aria-controls={anchor ? id : undefined}
        aria-label={label ? `${label}: ${current?.label ?? ""}` : undefined}
        height={height}
        sx={[stretch && { flex: 1, minWidth: 0, justifyContent: "space-between" }, ...(Array.isArray(sx) ? sx : [sx])]}
      >
        <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>
          {current?.label ?? label}
        </Box>
      </Pill>
      <Menu id={id} anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)} slotProps={{ list: { role: "listbox", "aria-label": label } }}>
        {options.map((o) => {
          const on = String(o.value) === String(value);
          return (
            <MenuItem
              key={String(o.value)}
              selected={on}
              role="option"
              aria-selected={on}
              onClick={() => {
                setAnchor(null);
                if (!on) onChange(o.value);
              }}
            >
              <Box component="span" sx={{ flex: 1 }}>{o.label}</Box>
              {on && <Icon as={Check} size={16} />}
            </MenuItem>
          );
        })}
      </Menu>
    </>
  );
}

/** A date as a dropdown pill ("Thu 10 Dec ⌄") over the native date picker. value: "YYYY-MM-DD". */
export function DatePill({ value, onChange, label = "Date", display, min, max, stretch, sx, height }) {
  const input = useRef(null);
  return (
    <Box sx={[{ position: "relative", display: "inline-flex", flex: stretch ? 1 : "none", minWidth: 0 }, ...(Array.isArray(sx) ? sx : [sx])]}>
      <Pill
        endIcon={ChevronDown}
        height={height}
        aria-label={`${label}: ${display}`}
        onClick={() => {
          try {
            input.current?.showPicker();
          } catch {
            input.current?.focus();
          }
        }}
        sx={{ flex: 1, minWidth: 0, justifyContent: "space-between" }}
      >
        <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>
          {display}
        </Box>
      </Pill>
      <Box
        component="input"
        ref={input}
        type="date"
        tabIndex={-1}
        aria-hidden
        value={value}
        min={min}
        max={max}
        onChange={(e) => e.target.value && onChange(e.target.value)}
        sx={{ position: "absolute", inset: 0, opacity: 0, pointerEvents: "none", width: "100%", border: 0 }}
      />
    </Box>
  );
}

/** Section title row: "This week" + an optional count and actions on the right. */
export function SectionHead({ title, count, children, sx, id, as = "h2" }) {
  return (
    <Box sx={[{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 3, flexWrap: "wrap", mb: { xs: 2.5, lg: 4 }, minHeight: 36 }, ...(Array.isArray(sx) ? sx : [sx])]}>
      <Typography variant="h2" component={as} id={id}>
        {title}
        {count != null && (
          <Box component="span" sx={{ color: "muted", fontWeight: 500, fontSize: "0.75em", ml: 1.5 }}>
            · {count}
          </Box>
        )}
      </Typography>
      {children && <Box sx={{ display: "flex", gap: 2, alignItems: "center", flexWrap: "wrap" }}>{children}</Box>}
    </Box>
  );
}

/** The ↗ on a card: a link to the related screen, drawn as an arrow (it never opens a menu). */
export function Kebab({ to, label, sx }) {
  return (
    <IconButton
      component={RouterLink}
      to={to}
      aria-label={label}
      sx={[{ ...touchArea, position: "absolute", right: 6, top: 8, width: 32, height: 32, color: "muted2", borderRadius: "50%", "&:hover": { bgcolor: "rgba(18,18,18,.06)", color: "ink" } }, ...(Array.isArray(sx) ? sx : [sx])]}
    >
      <Icon as={ArrowUpRight} size={18} />
    </IconButton>
  );
}

/** A small rounded pill label: ink "Learner", butter "Waiting", etc. */
export function Tag({ children, tone = "ink", icon, sx }) {
  const dark = tone === "ink";
  return (
    <Box
      component="span"
      sx={[
        {
          display: "inline-flex",
          alignItems: "center",
          gap: 1.25,
          height: 28,
          px: 2.5,
          borderRadius: 999,
          bgcolor: tone,
          color: dark ? "paper" : "ink",
          fontSize: 12,
          fontWeight: 600,
          whiteSpace: "nowrap",
          flex: "none",
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {icon && <Icon as={icon} size={12} stroke={2} />}
      {children}
    </Box>
  );
}

/** Keeps each word of a name whole, so "Path-1 Batch-1" never breaks at a hyphen. */
export function KeepWords({ text = "" }) {
  return String(text)
    .split(" ")
    .map((w, i) => (
      <span key={i} style={{ whiteSpace: "nowrap" }}>
        {i ? " " : ""}
        {w}
      </span>
    ));
}
