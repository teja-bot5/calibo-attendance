// The only place colours, type, radii, spacing and motion values live (DESIGN.md v2 "Tokens" + "MUI theme mapping").
// Components read these through the theme; they never hold hex values of their own.
import { createTheme } from "@mui/material/styles";
import fontLatin from "./assets/fonts/google-sans-flex-latin.woff2";
import fontLatinExt from "./assets/fonts/google-sans-flex-latin-ext.woff2";
import fontSerif from "./assets/fonts/instrument-serif-latin.woff2";

export const tokens = {
  // Ground and surfaces: a near-white, faintly warm ground; white surfaces; one tone step for wells.
  bg: "#F7F7F4",
  surface: "#FFFFFF",
  sunken: "#EDEDE8",
  hairline: "rgba(20,20,19,.08)",
  hover: "rgba(20,20,19,.04)",
  selected: "rgba(20,20,19,.07)",
  disabled: "rgba(20,20,19,.38)",
  fieldBorder: "rgba(20,20,19,.22)",
  // The 1px base under a pressable name chip (it "sits" on it; pressing moves the chip down onto it).
  chipBase: "rgba(20,20,19,.20)",
  scrim: "rgba(20,20,19,.32)",
  text: "#141413",
  text2: "#52524D",
  text3: "#6B6B66",
  // Ink: primary pill buttons, the active nav pill, metadata chips, the selected segment.
  ink: "#141413",
  inkHover: "#2E2E2B",
  onInk: "#FFFFFF",
  onInk2: "rgba(255,255,255,.72)",
  onInkHover: "rgba(255,255,255,.08)",
  // Yellow is an accent only: today's ring, count badges, the hold-to-sign fill. Dark text on it.
  accent: "#FFC412",
  accentInk: "#8A6200",
  status: {
    present: { ink: "#1E7B34", tint: "#E3F2E7" },
    late: { ink: "#B54708", tint: "#FEF0E6" },
    absent: { ink: "#B42318", tint: "#FBE4E1" },
    leave: { ink: "#1A56C4", tint: "#E6EEFC" },
    noClass: { ink: "#6B6B66", tint: "#EDEDE8" },
  },
  // Batch identity: dot, completion ring and the hero's blurred wash. `ink` is ≥4.5:1 on white and on bg.
  batch: [
    { name: "violet", ink: "#6B46D9", wash: "#B9A6F2" },
    { name: "teal", ink: "#0B7A75", wash: "#86D3CC" },
    { name: "magenta", ink: "#B02E76", wash: "#EDA6CB" },
    { name: "sky", ink: "#0A6FA8", wash: "#8CC7EA" },
    { name: "olive", ink: "#5F7310", wash: "#C6D686" },
    { name: "slate", ink: "#4F5D75", wash: "#B3BDCF" },
  ],
  // Glass: the one hero card per screen and the floating phone nav. Never on lists or tables.
  glass: {
    fill: "rgba(255,255,255,.58)",
    edge: "rgba(255,255,255,.80)",
    blur: "blur(28px) saturate(160%)",
    shadow: "0 1px 1px rgba(20,20,19,.04), 0 24px 48px -24px rgba(20,20,19,.28)",
  },
  navGlass: {
    fill: "rgba(255,255,255,.84)",
    edge: "rgba(20,20,19,.08)",
    blur: "blur(20px) saturate(180%)",
    shadow: "0 12px 32px -12px rgba(20,20,19,.24)",
  },
  shadowFloat: "0 8px 24px -8px rgba(20,20,19,.18)",
  // Chart bars at rest: a light neutral; the selected (or latest) bar is ink.
  chartBar: "#D6D6CF",
  chartBarHover: "#B8B8B1",
  // Inside of a punched hole on the attendance card: the card's edge shading into it.
  holeFill: "rgba(20,20,19,.07)",
  holeInset: "inset 0 1.5px 2px rgba(20,20,19,.22)",
};

/** A batch's identity colour, fixed by its id (six colours, then they repeat). */
export const batchTone = (id) => tokens.batch[(Math.max(1, Number(id) || 1) - 1) % tokens.batch.length];

// Controls 12, cards 20, sheets 28. Buttons, chips, nav and segments are pills (999).
export const radius = { control: 12, card: 20, sheet: 28, round: 999 };

export const layout = {
  sidebar: 232,
  contentMax: 1200,
  edgePhone: 16,
  edgeDesktop: 32,
  rowPhone: 56,
  rowDesktop: 48,
  cardPad: 20,
  topBar: 56,
  // Floating phone nav: 64 tall, 12 above the bottom edge (plus the safe area).
  bottomNav: 64,
  bottomNavGap: 12,
};
// Bottom padding under phone content so nothing ends under the floating nav (or a floating action bar).
layout.navFootprint = layout.bottomNav + layout.bottomNavGap;
layout.clearNav = `calc(${layout.navFootprint + 16}px + env(safe-area-inset-bottom))`;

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
// Display only: page headlines and hero numbers. Never for UI text, labels or tables.
export const SERIF = '"Instrument Serif", "Iowan Old Style", Georgia, serif';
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

const serif = (phone, desk) => ({
  fontFamily: SERIF,
  fontWeight: 400,
  fontSize: rem(phone[0]),
  lineHeight: `${phone[1]}px`,
  letterSpacing: "-0.01em",
  "@media (min-width:1024px)": { fontSize: rem(desk[0]), lineHeight: `${desk[1]}px` },
});

const theme = createTheme({
  breakpoints: { values: { xs: 0, sm: 600, md: 768, lg: 1024, xl: 1440 } },
  spacing: 4,
  shape: { borderRadius: radius.control },
  shadows: Array(25).fill("none"),
  palette: {
    mode: "light",
    background: { default: tokens.bg, paper: tokens.surface },
    text: { primary: tokens.text, secondary: tokens.text2, disabled: tokens.disabled },
    primary: { main: tokens.ink, dark: tokens.inkHover, contrastText: tokens.onInk },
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
    // h1: the page headline, in the display serif ("Morning, Priya.", "Who's missing today?").
    h1: serif([36, 40], [48, 52]),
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
    // Figures (KPI values, counts): tabular sans, never monospace.
    figure: type(28, 36, 500, { letterSpacing: "-0.01em", fontVariantNumeric: "tabular-nums" }),
    figureLg: type(40, 44, 500, { letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums" }),
    // The one hero number on a screen (the learner's %), in the display serif.
    hero: { ...serif([64, 64], [88, 88]), letterSpacing: "-0.02em", fontVariantNumeric: "lining-nums" },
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
theme.serif = SERIF;

const sansFace = (src, range) => `
      @font-face {
        font-family: "Google Sans Flex";
        font-style: normal;
        font-weight: 400 600;
        font-display: swap;
        src: url(${src}) format("woff2");
        unicode-range: ${range};
      }`;

theme.components = {
  MuiCssBaseline: {
    styleOverrides: `
      ${sansFace(fontLatinExt, "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF")}
      ${sansFace(fontLatin, "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD")}
      @font-face {
        font-family: "Instrument Serif";
        font-style: normal;
        font-weight: 400;
        font-display: swap;
        src: url(${fontSerif}) format("woff2");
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

  // Buttons are pills. Primary = ink pill, white label, flat: no shadow, no gradient.
  MuiButton: {
    defaultProps: { disableElevation: true, disableRipple: true },
    styleOverrides: {
      root: {
        borderRadius: radius.round,
        boxShadow: "none",
        // 44px tap target below 1024px; 40 with a pointer.
        minHeight: 44,
        "@media (min-width: 1024px)": { minHeight: 40 },
        paddingInline: 18,
        whiteSpace: "nowrap",
        ...press(0.97),
        "&:hover": { boxShadow: "none" },
      },
      sizeSmall: { minHeight: 44, paddingInline: 14, fontSize: rem(13), "@media (min-width: 1024px)": { minHeight: 32 } },
      sizeLarge: { minHeight: 52, paddingInline: 24 },
      containedPrimary: {
        minHeight: 52,
        paddingInline: 24,
        color: tokens.onInk,
        backgroundColor: tokens.ink,
        ...press(0.98),
        "&:hover": { backgroundColor: tokens.inkHover },
        "&.Mui-disabled": { backgroundColor: tokens.sunken, color: tokens.text3 },
        "@media (min-width: 1024px)": { minHeight: 52 },
      },
      outlined: {
        color: tokens.text,
        backgroundColor: tokens.surface,
        borderColor: tokens.fieldBorder,
        "&:hover": { backgroundColor: tokens.bg, borderColor: tokens.text3 },
        "&.Mui-disabled": { color: tokens.text3, borderColor: tokens.hairline },
      },
      text: {
        color: tokens.text,
        "&:hover": { backgroundColor: tokens.hover },
        "&.Mui-disabled": { color: tokens.text3 },
      },
    },
  },

  MuiIconButton: {
    styleOverrides: {
      root: {
        borderRadius: radius.round,
        color: tokens.text2,
        minWidth: 44,
        minHeight: 44,
        "@media (min-width: 1024px)": { minWidth: 36, minHeight: 36 },
        ...press(0.97),
        "&:hover": { backgroundColor: tokens.hover, color: tokens.text },
        "&.Mui-disabled": { color: tokens.disabled },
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
      paper: { border: "none", boxShadow: tokens.shadowFloat, borderRadius: radius.control + 4, marginTop: 4 },
    },
  },
  MuiMenu: {
    styleOverrides: {
      list: { padding: 6 },
    },
  },
  MuiMenuItem: {
    styleOverrides: {
      root: {
        minHeight: 44,
        borderRadius: radius.control - 2,
        gap: 12,
        fontSize: rem(15),
        "@media (min-width: 600px)": { minHeight: 44 },
        "@media (min-width: 1024px)": { minHeight: 40 },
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
      tooltip: { backgroundColor: tokens.ink, color: tokens.onInk, fontSize: rem(12), borderRadius: radius.control - 4 },
    },
  },

  // Phone top bar: on the ground, no rule under it.
  MuiAppBar: {
    defaultProps: { elevation: 0, color: "inherit", position: "sticky" },
    styleOverrides: {
      root: {
        backgroundColor: tokens.bg,
        color: tokens.text,
        border: "none",
        borderRadius: 0,
      },
    },
  },
  MuiToolbar: {
    styleOverrides: { root: { minHeight: layout.topBar, "@media (min-width:0px)": { minHeight: layout.topBar } } },
  },

  MuiDivider: { styleOverrides: { root: { borderColor: tokens.hairline } } },

  // Sidebar rows: pills; active = ink pill with white label (same language as the phone nav).
  MuiListItemButton: {
    styleOverrides: {
      root: {
        minHeight: 40,
        borderRadius: radius.round,
        paddingInline: 14,
        gap: 12,
        color: tokens.text2,
        ...press(0.98),
        "&:hover": { backgroundColor: tokens.hover, color: tokens.text },
        "&.Mui-selected": { backgroundColor: tokens.ink, color: tokens.onInk },
        "&.Mui-selected:hover": { backgroundColor: tokens.inkHover },
      },
    },
  },
  MuiListItemIcon: { styleOverrides: { root: { minWidth: 0, color: "inherit" } } },

  // Segmented pills (2–4 choices): sunken pill track, the selected segment is an ink pill.
  MuiTabs: {
    styleOverrides: {
      root: {
        minHeight: 50,
        padding: 3,
        "@media (min-width: 1024px)": { minHeight: 38 },
        borderRadius: radius.round,
        backgroundColor: tokens.sunken,
        display: "inline-flex",
        maxWidth: "100%",
      },
      indicator: {
        top: 3,
        bottom: 3,
        height: "auto",
        borderRadius: radius.round,
        backgroundColor: tokens.ink,
        zIndex: 0,
        // No slide: animating left/width stutters. The selected label's colour change is the feedback.
        transition: "none",
      },
    },
  },
  MuiTab: {
    styleOverrides: {
      root: {
        zIndex: 1,
        minHeight: 44,
        "@media (min-width: 1024px)": { minHeight: 32 },
        minWidth: 0,
        paddingBlock: 6,
        paddingInline: 16,
        borderRadius: radius.round,
        fontSize: rem(13),
        lineHeight: "20px",
        fontWeight: 500,
        color: tokens.text2,
        transition: `color ${motion.base}ms ${motion.ease}`,
        "@media (hover: hover)": { "&:hover:not(.Mui-selected)": { color: tokens.text } },
        "&.Mui-selected": { color: tokens.onInk },
        "&.Mui-disabled": { color: tokens.disabled },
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

  // Chips. Default: neutral pill. variant="status": tint + dark text + 6px dot (data-status="late").
  // variant="meta": small ink chip with white text, for metadata ("8 learners", "9:30 am").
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
          {
            props: { variant: "meta" },
            style: {
              height: 24,
              gap: 6,
              paddingInline: 10,
              fontSize: rem(12),
              backgroundColor: tokens.ink,
              color: tokens.onInk,
              fontVariantNumeric: "tabular-nums",
              "& .MuiChip-label": { padding: 0 },
              "& .MuiChip-icon": { margin: 0, color: "inherit" },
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
        paddingInline: 14,
        minHeight: 20,
        // 16px on phone: smaller inputs make iOS Safari zoom the page on focus.
        fontSize: rem(16),
        "@media (min-width: 1024px)": { paddingBlock: 10, fontSize: rem(15) },
      },
    },
  },
  MuiFormHelperText: { styleOverrides: { root: { marginInline: 0, fontSize: rem(13) } } },

  MuiCheckbox: {
    defaultProps: { disableRipple: true },
    styleOverrides: {
      root: {
        color: tokens.fieldBorder,
        width: 44,
        height: 44,
        "@media (min-width: 1024px)": { width: 36, height: 36 },
        "&.Mui-checked, &.MuiCheckbox-indeterminate": { color: tokens.ink },
        "&:hover": { backgroundColor: tokens.hover },
      },
    },
  },
  MuiSwitch: { defaultProps: { disableRipple: true } },

  // Loading placeholders: the sunken tone, no shimmer (nothing animates on load).
  MuiSkeleton: {
    defaultProps: { animation: false },
    styleOverrides: { root: { backgroundColor: tokens.sunken } },
  },

  MuiAvatar: {
    styleOverrides: {
      root: { backgroundColor: tokens.sunken, color: tokens.text, fontSize: rem(13), fontWeight: 500 },
    },
  },
  MuiFab: { defaultProps: { disableRipple: true } },
  MuiLink: { defaultProps: { underline: "hover", color: "inherit" } },
};

export default theme;
