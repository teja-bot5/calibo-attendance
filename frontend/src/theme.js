// The only place colours, type, radii, spacing and motion values live (DESIGN.md "Tokens" + "MUI theme mapping").
// Components read these through the theme; they never hold hex values of their own.
import { createTheme } from "@mui/material/styles";
import fontLatin from "./assets/fonts/google-sans-flex-latin.woff2";
import fontLatinExt from "./assets/fonts/google-sans-flex-latin-ext.woff2";

export const tokens = {
  bg: "#F6F5F2",
  surface: "#FFFFFF",
  sunken: "#EFEDE8",
  hairline: "rgba(23,23,21,.08)",
  hover: "rgba(23,23,21,.04)",
  selected: "rgba(23,23,21,.07)",
  disabled: "rgba(23,23,21,.38)",
  fieldBorder: "rgba(23,23,21,.24)",
  // The 1px base under a pressable chip (it "sits" on it; pressing moves the chip down onto it).
  chipBase: "rgba(23,23,21,.20)",
  scrim: "rgba(23,23,21,.32)",
  text: "#171715",
  text2: "#55544F",
  text3: "#6E6D67",
  accent: "#FFC412",
  accentHover: "#F5B800",
  accentInk: "#8A6200",
  accentFill: "#E3A200", // hold-to-confirm progress fill: a deeper yellow under the same dark label
  status: {
    present: { ink: "#1E7B34", tint: "#E3F2E7" },
    late: { ink: "#B54708", tint: "#FEF0E6" },
    absent: { ink: "#B42318", tint: "#FBE4E1" },
    leave: { ink: "#1A56C4", tint: "#E6EEFC" },
    noClass: { ink: "#6E6D67", tint: "#EFEDE8" },
  },
  shadowFloat: "0 8px 24px -8px rgba(23,23,21,.18)",
  // The learner's attendance card is a rendered object (DESIGN "Moments"): a real soft shadow
  // and a faint paper grain. Used by that card only.
  shadowCard: "0 1px 2px rgba(23,23,21,.06), 0 14px 32px -14px rgba(23,23,21,.28)",
  paperGrain:
    "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .09 0 0 0 0 .09 0 0 0 0 .08 0 0 0 .055 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
  // Inside of a punched hole: the shadow of the card's edge falling into it.
  holeInset: "inset 0 1.5px 2px rgba(23,23,21,.28)",
};

export const radius = { control: 8, card: 12, sheet: 16, round: 999 };

export const layout = {
  sidebar: 232,
  contentMax: 1200,
  edgePhone: 16,
  edgeDesktop: 32,
  rowPhone: 56,
  rowDesktop: 48,
  cardPad: 20,
  topBar: 56,
  bottomNav: 64,
};

export const motion = {
  ease: "cubic-bezier(0.23,1,0.32,1)",
  easeArray: [0.23, 1, 0.32, 1],
  drawer: "cubic-bezier(0.32,0.72,0,1)",
  press: 120,
  fast: 150,
  base: 200,
  slow: 250,
  sheet: 300,
};

export const icon = { size: 18, stroke: 1.5 };

const FONT = '"Google Sans Flex", system-ui, -apple-system, "Segoe UI", sans-serif';
const rem = (px) => `${px / 16}rem`;
const type = (size, line, weight = 400, extra = {}) => ({
  fontSize: rem(size),
  lineHeight: `${line}px`,
  fontWeight: weight,
  letterSpacing: 0,
  ...extra,
});

// Press feedback replaces the ripple. Reduced motion → no scale.
const press = (scale = 0.97) => ({
  "@media (prefers-reduced-motion: no-preference)": {
    transition: `transform ${motion.press}ms ${motion.ease}, background-color ${motion.fast}ms ${motion.ease}`,
    "&:active:not(.Mui-disabled)": { transform: `scale(${scale})` },
  },
});

const focusRing = {
  "&.Mui-focusVisible, &:focus-visible": {
    outline: `2px solid ${tokens.text}`,
    outlineOffset: 2,
  },
};

const theme = createTheme({
  breakpoints: { values: { xs: 0, sm: 600, md: 768, lg: 1024, xl: 1440 } },
  spacing: 4,
  shape: { borderRadius: radius.control },
  shadows: Array(25).fill("none"),
  palette: {
    mode: "light",
    background: { default: tokens.bg, paper: tokens.surface },
    text: { primary: tokens.text, secondary: tokens.text2, disabled: tokens.disabled },
    primary: { main: tokens.accent, dark: tokens.accentHover, contrastText: tokens.text },
    secondary: { main: tokens.text, contrastText: tokens.surface },
    error: { main: tokens.status.absent.ink, light: tokens.status.absent.tint, contrastText: tokens.surface },
    success: { main: tokens.status.present.ink, light: tokens.status.present.tint, contrastText: tokens.surface },
    warning: { main: tokens.status.late.ink, light: tokens.status.late.tint, contrastText: tokens.surface },
    info: { main: tokens.status.leave.ink, light: tokens.status.leave.tint, contrastText: tokens.surface },
    divider: tokens.hairline,
    action: {
      hover: tokens.hover,
      selected: tokens.selected,
      focus: tokens.hover,
      disabled: tokens.disabled,
      disabledBackground: tokens.sunken,
    },
    // Custom groups, read by components as theme.palette.status.present.ink etc.
    status: tokens.status,
    sunken: tokens.sunken,
    accentInk: tokens.accentInk,
  },
  typography: {
    fontFamily: FONT,
    h1: type(28, 36, 600, { letterSpacing: "-0.015em" }),
    h2: type(22, 28, 500, { letterSpacing: "-0.01em" }),
    h3: type(17, 24, 500),
    h4: type(15, 22, 500),
    h5: type(15, 22, 500),
    h6: type(15, 22, 500),
    subtitle1: type(15, 22, 500),
    subtitle2: type(13, 18, 500),
    body1: type(15, 22),
    body2: type(13, 18),
    caption: type(12, 16),
    // Overline would be an eyebrow label: neutralised to a plain caption.
    overline: type(12, 16, 500, { textTransform: "none" }),
    button: type(15, 20, 600, { textTransform: "none" }),
    // Figures (KPI values, attendance %): tabular, never monospace.
    figure: type(28, 36, 500, { letterSpacing: "-0.01em", fontVariantNumeric: "tabular-nums" }),
    figureLg: type(40, 44, 500, { letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums" }),
  },
  transitions: {
    easing: {
      easeInOut: motion.ease,
      easeOut: motion.ease,
      easeIn: motion.ease,
      sharp: motion.ease,
    },
    duration: {
      shortest: motion.press,
      shorter: motion.fast,
      short: motion.base,
      standard: motion.slow,
      complex: motion.sheet,
      enteringScreen: motion.sheet,
      leavingScreen: motion.slow,
    },
  },
});

// Extra values components need that MUI has no slot for.
theme.tokens = tokens;
theme.radius = radius;
theme.layout = layout;
theme.motion = motion;
theme.icon = icon;

theme.components = {
  MuiCssBaseline: {
    styleOverrides: `
      @font-face {
        font-family: "Google Sans Flex";
        font-style: normal;
        font-weight: 400 600;
        font-display: swap;
        src: url(${fontLatinExt}) format("woff2");
        unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF;
      }
      @font-face {
        font-family: "Google Sans Flex";
        font-style: normal;
        font-weight: 400 600;
        font-display: swap;
        src: url(${fontLatin}) format("woff2");
        unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
      }
      html { -webkit-text-size-adjust: 100%; }
      button, input, select, textarea { font: inherit; letter-spacing: inherit; }
      body {
        background: ${tokens.bg};
        color: ${tokens.text};
        -webkit-font-smoothing: antialiased;
        -moz-osx-font-smoothing: grayscale;
        -webkit-tap-highlight-color: transparent;
        caret-color: ${tokens.text};
        scrollbar-color: ${tokens.fieldBorder} transparent;
      }
      ::selection { background: ${tokens.accent}; color: ${tokens.text}; }
      a { color: inherit; text-underline-offset: 3px; text-decoration-thickness: 1px; }
      :focus-visible { outline: 2px solid ${tokens.text}; outline-offset: 2px; }
      @media (prefers-reduced-motion: reduce) {
        *, *::before, *::after {
          animation-duration: 0.01ms !important;
          animation-iteration-count: 1 !important;
          transition-duration: 0.01ms !important;
        }
      }
    `,
  },

  // Ripple off everywhere; a small press scale instead.
  MuiButtonBase: {
    defaultProps: { disableRipple: true, disableTouchRipple: true },
    styleOverrides: { root: { ...focusRing } },
  },

  MuiButton: {
    defaultProps: { disableElevation: true, disableRipple: true },
    styleOverrides: {
      root: {
        borderRadius: radius.control,
        boxShadow: "none",
        minHeight: 40,
        paddingInline: 16,
        whiteSpace: "nowrap",
        ...press(0.97),
        "&:hover": { boxShadow: "none" },
      },
      sizeSmall: { minHeight: 32, paddingInline: 12, fontSize: rem(13) },
      sizeLarge: { minHeight: 48, paddingInline: 20, borderRadius: radius.card },
      // DESIGN "Primary button": 48px, radius 12, whatever size the caller passes.
      containedPrimary: {
        minHeight: 48,
        paddingInline: 20,
        borderRadius: radius.card,
        color: tokens.text,
        ...press(0.98),
        "&:hover": { backgroundColor: tokens.accentHover },
        "&.Mui-disabled": { backgroundColor: tokens.sunken, color: tokens.text3 },
      },
      outlined: {
        color: tokens.text,
        backgroundColor: tokens.surface,
        borderColor: tokens.fieldBorder,
        "&:hover": { backgroundColor: tokens.bg, borderColor: tokens.fieldBorder },
      },
      text: {
        color: tokens.text,
        "&:hover": { backgroundColor: tokens.hover },
      },
    },
  },

  MuiIconButton: {
    styleOverrides: {
      root: {
        borderRadius: radius.control,
        color: tokens.text2,
        ...press(0.97),
        "&:hover": { backgroundColor: tokens.hover },
      },
    },
  },

  MuiPaper: {
    defaultProps: { elevation: 0 },
    styleOverrides: {
      root: { backgroundImage: "none" },
      rounded: { borderRadius: radius.card },
      elevation0: { border: `1px solid ${tokens.hairline}` },
      outlined: { borderColor: tokens.hairline },
    },
  },

  MuiCard: { defaultProps: { elevation: 0 } },
  MuiCardContent: {
    styleOverrides: { root: { padding: layout.cardPad, "&:last-child": { paddingBottom: layout.cardPad } } },
  },

  // Floating things: soft shadow, no border (elevation declared once).
  MuiPopover: {
    styleOverrides: {
      paper: { border: "none", boxShadow: tokens.shadowFloat, borderRadius: radius.card, marginTop: 4 },
    },
  },
  MuiMenu: {
    styleOverrides: {
      list: { padding: 4 },
    },
  },
  MuiMenuItem: {
    styleOverrides: {
      root: {
        minHeight: 40,
        borderRadius: radius.control,
        gap: 12,
        fontSize: rem(15),
        "@media (min-width: 600px)": { minHeight: 40 },
        "&:hover": { backgroundColor: tokens.hover },
        "&.Mui-selected, &.Mui-selected:hover": { backgroundColor: tokens.selected },
      },
    },
  },
  MuiDialog: {
    styleOverrides: { paper: { border: "none", boxShadow: tokens.shadowFloat, borderRadius: radius.sheet } },
  },
  MuiDrawer: {
    defaultProps: {
      transitionDuration: { enter: motion.sheet, exit: motion.slow },
      slotProps: { transition: { easing: { enter: motion.drawer, exit: motion.drawer } } },
    },
    styleOverrides: {
      paper: { border: "none", boxShadow: tokens.shadowFloat },
      paperAnchorBottom: { borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet },
    },
  },
  MuiBackdrop: {
    styleOverrides: { root: { "&:not(.MuiBackdrop-invisible)": { backgroundColor: tokens.scrim } } },
  },
  MuiTooltip: {
    styleOverrides: {
      tooltip: { backgroundColor: tokens.text, color: tokens.surface, fontSize: rem(12), borderRadius: radius.control },
    },
  },

  MuiAppBar: {
    defaultProps: { elevation: 0, color: "inherit", position: "sticky" },
    styleOverrides: {
      root: {
        backgroundColor: tokens.bg,
        color: tokens.text,
        border: "none",
        borderBottom: `1px solid ${tokens.hairline}`,
        borderRadius: 0,
      },
    },
  },
  MuiToolbar: {
    styleOverrides: { root: { minHeight: layout.topBar, "@media (min-width:0px)": { minHeight: layout.topBar } } },
  },

  MuiDivider: { styleOverrides: { root: { borderColor: tokens.hairline } } },

  // Sidebar / list rows: active = neutral grey fill, no colour.
  MuiListItemButton: {
    styleOverrides: {
      root: {
        minHeight: 40,
        borderRadius: radius.control,
        paddingInline: 12,
        gap: 12,
        color: tokens.text2,
        ...press(0.98),
        "&:hover": { backgroundColor: tokens.hover },
        "&.Mui-selected": { backgroundColor: tokens.selected, color: tokens.text },
        "&.Mui-selected:hover": { backgroundColor: tokens.selected },
      },
    },
  },
  MuiListItemIcon: { styleOverrides: { root: { minWidth: 0, color: "inherit" } } },

  MuiBottomNavigation: {
    styleOverrides: {
      root: {
        height: layout.bottomNav,
        backgroundColor: tokens.surface,
        borderTop: `1px solid ${tokens.hairline}`,
      },
    },
  },
  MuiBottomNavigationAction: {
    styleOverrides: {
      root: {
        minWidth: 0,
        padding: "8px 4px",
        gap: 4,
        color: tokens.text3,
        "&.Mui-selected": { color: tokens.text },
        "&.Mui-focusVisible, &:focus-visible": { outlineOffset: -4, borderRadius: radius.control },
      },
      label: {
        fontSize: rem(12),
        lineHeight: "16px",
        fontWeight: 400,
        transition: "none",
        "&.Mui-selected": { fontSize: rem(12), fontWeight: 500 },
      },
    },
  },

  // Tabs as a segmented control: sunken track, white segment for the selected tab.
  MuiTabs: {
    styleOverrides: {
      root: {
        minHeight: 44,
        padding: 2,
        "@media (min-width: 1024px)": { minHeight: 36 },
        borderRadius: radius.control,
        backgroundColor: tokens.sunken,
        display: "inline-flex",
      },
      indicator: {
        top: 2,
        bottom: 2,
        height: "auto",
        borderRadius: radius.control - 2,
        backgroundColor: tokens.surface,
        border: `1px solid ${tokens.hairline}`,
        zIndex: 0,
        transition: "none",
      },
    },
  },
  MuiTab: {
    styleOverrides: {
      root: {
        zIndex: 1,
        minHeight: 40,
        "@media (min-width: 1024px)": { minHeight: 32 },
        minWidth: 0,
        paddingBlock: 6,
        paddingInline: 14,
        borderRadius: radius.control - 2,
        fontSize: rem(13),
        lineHeight: "20px",
        fontWeight: 500,
        color: tokens.text2,
        "&.Mui-selected": { color: tokens.text },
        "&.Mui-focusVisible": { outlineOffset: -2 },
      },
    },
  },

  MuiTableCell: {
    styleOverrides: {
      root: {
        borderBottom: `1px solid ${tokens.hairline}`,
        fontSize: rem(15),
        paddingBlock: 12,
        paddingInline: 16,
        fontVariantNumeric: "tabular-nums",
      },
      head: {
        fontSize: rem(12),
        lineHeight: "16px",
        fontWeight: 500,
        color: tokens.text3,
        backgroundColor: "transparent",
        textTransform: "none",
        letterSpacing: 0,
        paddingBlock: 10,
      },
    },
  },
  MuiTableRow: { styleOverrides: { root: { "&:last-child td": { borderBottom: 0 } } } },

  // Status chip: tint + dark text + 6px dot. `<Chip variant="status" data-status="late" />`.
  MuiChip: {
    styleOverrides: {
      root: {
        height: 24,
        borderRadius: radius.round,
        fontSize: rem(13),
        fontWeight: 500,
        backgroundColor: tokens.sunken,
        color: tokens.text2,
        transition: `background-color ${motion.base}ms ${motion.ease}, color ${motion.base}ms ${motion.ease}`,
        variants: [
          {
            props: { variant: "status" },
            style: {
              gap: 6,
              paddingInline: 10,
              "& .MuiChip-label": { padding: 0 },
              "& .MuiChip-icon": { margin: 0, color: "inherit" },
              ...Object.fromEntries(
                Object.entries(tokens.status).map(([key, s]) => [
                  `&[data-status="${key}"]`,
                  { backgroundColor: s.tint, color: s.ink },
                ]),
              ),
            },
          },
        ],
      },
      label: { paddingInline: 10 },
    },
  },

  // Labels sit above dense fields; no floating label, no notch.
  MuiInputLabel: {
    defaultProps: { shrink: true },
    styleOverrides: {
      root: {
        position: "static",
        transform: "none",
        marginBottom: 6,
        fontSize: rem(13),
        lineHeight: "18px",
        fontWeight: 500,
        color: tokens.text,
        "&.Mui-focused": { color: tokens.text },
        "&.Mui-error": { color: tokens.status.absent.ink },
      },
    },
  },
  MuiOutlinedInput: {
    styleOverrides: {
      root: {
        borderRadius: radius.control,
        backgroundColor: tokens.surface,
        fontSize: rem(15),
        "& .MuiOutlinedInput-notchedOutline": { top: 0, borderColor: tokens.fieldBorder },
        "& .MuiOutlinedInput-notchedOutline legend": { display: "none" },
        "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: tokens.text3 },
        "&.Mui-focused .MuiOutlinedInput-notchedOutline": { borderColor: tokens.text, borderWidth: 1.5 },
      },
      input: {
        paddingBlock: 12,
        paddingInline: 12,
        minHeight: 20,
        // 16px on phone: smaller inputs make iOS Safari zoom the page on focus.
        fontSize: rem(16),
        "@media (min-width: 1024px)": { paddingBlock: 10, fontSize: rem(15) },
      },
    },
  },
  MuiFormHelperText: { styleOverrides: { root: { marginInline: 0, fontSize: rem(13) } } },

  MuiAvatar: {
    styleOverrides: {
      root: { backgroundColor: tokens.sunken, color: tokens.text, fontSize: rem(13), fontWeight: 500 },
    },
  },
  MuiFab: { defaultProps: { disableRipple: true } },
  MuiLink: { defaultProps: { underline: "hover", color: "inherit" } },
};

export default theme;
