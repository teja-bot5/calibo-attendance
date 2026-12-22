// The only place colours, type, radii, spacing and motion values live (DESIGN.md "Tokens").
// Components read these through the theme (sx strings like "mint" or t.palette.mint), never hex.
import { createTheme } from "@mui/material/styles";
import pj400 from "./assets/fonts/pj400.woff2";
import pj500 from "./assets/fonts/pj500.woff2";
import pj600 from "./assets/fonts/pj600.woff2";
import pj700 from "./assets/fonts/pj700.woff2";
import pj800 from "./assets/fonts/pj800.woff2";
import hg400 from "./assets/fonts/hg400.woff2";
import hg500 from "./assets/fonts/hg500.woff2";

export const colors = {
  sky: "#E5F1FD", // pale sky (install sheet, quiet fills)
  paper: "#FFFFFF",
  ink: "#121212", // text, primary buttons, filled P
  ink2: "#1E1E1E", // frame, rail, dark card, tab bar
  muted: "#7C7C78", // labels, table headers
  muted2: "#55554F", // secondary text on pastel cards
  muted3: "#6B6B68", // tiny notes on cards, field labels
  onDark: "#BDBDB8", // body text on the dark card
  railIcon: "#8A8A86",
  line: "#EDEDEA",
  line2: "#F2F2F0", // row dividers
  field: "#E3E3E0", // pill and field borders
  stone: "#F2F2F0", // circle buttons, absent fill, segmented ground
  well: "#F7F7F5", // diff list, quiet wells
  blue: "#E2EFFC", // hero card, summary cards
  blueLine: "#C9DDF3",
  chartLine: "#5DA9F2",
  chartFill: "#B8DBFD",
  mint: "#D6EDDA",
  butter: "#F5F0D8",
  lavender: "#E5DEF0",
  skyBtn: "#BFE0FF",
  shadowCard: "#EAEAE7", // the strip under the dark card
  lineArt: "#5A5A57", // line-art rectangles on the dark card
  here: "#2E9E5B", // status text: Present, Approved, Done, Active (token name kept)
  lateText: "#C27A12", // Late · 9:41, Waiting, Not marked
  awayText: "#8A8A86", // Absent, Locked, Closed (token name kept)
  lateMark: "#D98A1C",
  leaveMark: "#7B6FD0",
  warnBorder: "#E8693B",
  warnFill: "#FFF6F1",
  warnText: "#B4532A",
  errorTile: "#FBEEE6",
  authGround: "#EFEFEC", // sign-in family ground
  authField: "#E2E2DE",
  authMuted: "#6B6B68",
  placeholder: "#A3A39E",
  authUnderline: "#C9C9C4",
  inkHover: "#2A2A2A",
  stoneHover: "#E9E9E6",
  skyBtnHover: "#D2E9FF",
  darkDisabled: "#3A3A38",
  fieldHover: "#CFCFCB",
  authGreen: "#138663", // under the fluid image while it loads
  onImage: "rgba(255,255,255,.18)", // back circle on the green card
  futureLabel: "#9AB6D3", // labels of days still to come on the bar chart
  scrim: "rgba(18,18,18,.32)",
};

/** Pastel fill per meaning. */
export const fills = { present: colors.mint, late: colors.butter, leave: colors.lavender, absent: colors.stone, waiting: colors.butter, none: colors.paper };

// Status words: the same four for every role (no "Here", no "Away"). Import these instead of
// writing the words by hand, so every screen says the same thing.
export const STATUS_LABEL = { PRESENT: "Present", LATE: "Late", ABSENT: "Absent", ON_LEAVE: "On leave" };
/** API status → its word ("Present" / "Late" / "Absent" / "On leave"); anything else → "Not marked". */
export const statusLabel = (status) => STATUS_LABEL[status] ?? "Not marked";
/** API status → StatusText tone. */
export const statusTone = (status) => ({ PRESENT: "here", LATE: "late", ABSENT: "away", ON_LEAVE: "ink" })[status] ?? "away";
/** API status → pastel fill token (calendar days, cards). */
export const statusFill = (status) => ({ PRESENT: "mint", LATE: "butter", ABSENT: "stone", ON_LEAVE: "lavender" })[status] ?? "paper";
/** The one line shown under status marks (StatusLegend). */
export const LEAVE_NOTE = "On leave = approved leave, doesn't count against you";
/** Attendance % as a whole number everywhere ("89%"), or an en dash when there's nothing to count. */
export const pctText = (p) => (p == null || Number.isNaN(Number(p)) ? "–" : `${Math.round(Number(p))}%`);

export const radii = { frame: 40, panel: 30, card: 24, cardPhone: 22, sheet: 28, banner: 18, field: 18, tile: 12, square: 10, pill: 999 };

export const frame = {
  side: 68, // sidebar rail, collapsed (icons only)
  sideOpen: 228, // sidebar rail, expanded (icons + labels)
  railInset: 16, // the rail floats 16px in from the window edges
  railRadius: 26,
  sideMs: 200, // sidebar width animation
  gap: 16, // space around side sheets
  tabBar: 72,
  tabSide: 16,
  tabBottom: 24,
  contentMax: 1760,
  edgePhone: 20,
  edgeHybrid: 32,
};
// Space to leave under phone content so nothing ends behind the tab bar.
frame.clearTabs = `calc(${frame.tabBar + frame.tabBottom + 40}px + env(safe-area-inset-bottom))`;

export const motion = { ease: "cubic-bezier(0.23,1,0.32,1)", easeArray: [0.23, 1, 0.32, 1], press: 120, fast: 160, sheet: 240 };

export const FONT = '"Plus Jakarta Sans", system-ui, -apple-system, "Segoe UI", sans-serif';
export const AUTH_FONT = '"Host Grotesk", "Plus Jakarta Sans", system-ui, sans-serif';

const face = (family, src, weight) => `@font-face{font-family:"${family}";src:url(${src}) format("woff2");font-weight:${weight};font-style:normal;font-display:swap}`;

// Press feedback: scale .97, none with reduced motion.
const press = {
  "@media (prefers-reduced-motion: no-preference)": {
    transition: `transform ${motion.press}ms ${motion.ease}, background-color ${motion.fast}ms ${motion.ease}`,
    "&:active:not(.Mui-disabled)": { transform: "scale(.97)" },
  },
};
const focusRing = { "&.Mui-focusVisible, &:focus-visible": { outline: `2px solid ${colors.ink}`, outlineOffset: 2 } };
// On touch screens every control gets a 44px tap area, even when it draws smaller.
export const touchArea = {
  position: "relative",
  "@media (pointer: coarse)": { "&::after": { content: '""', position: "absolute", inset: "50% auto auto 50%", width: "max(100%, 44px)", height: "max(100%, 44px)", transform: "translate(-50%,-50%)" } },
};

const theme = createTheme({
  breakpoints: { values: { xs: 0, sm: 600, md: 768, lg: 1024, xl: 1600 } },
  spacing: 4,
  shape: { borderRadius: radii.field },
  shadows: Array(25).fill("none"),
  palette: {
    mode: "light",
    primary: { main: colors.ink, dark: colors.inkHover, contrastText: colors.paper },
    secondary: { main: colors.chartLine },
    background: { default: colors.paper, paper: colors.paper },
    text: { primary: colors.ink, secondary: colors.muted, disabled: colors.awayText },
    divider: colors.line,
    success: { main: colors.here },
    warning: { main: colors.lateText },
    error: { main: colors.warnText, light: colors.warnFill },
    info: { main: colors.chartLine },
    action: { hover: "rgba(18,18,18,.04)", selected: "rgba(18,18,18,.06)", disabled: colors.awayText, disabledBackground: colors.stone },
    ...colors,
  },
  typography: {
    fontFamily: FONT,
    // Page title: 28 phone, 34–36 desktop.
    h1: { fontSize: 28, lineHeight: 1.15, fontWeight: 800, letterSpacing: "-0.02em", "@media (min-width:1024px)": { fontSize: 36 } },
    // Section title: 19 phone, 22–24 desktop.
    h2: { fontSize: 19, lineHeight: 1.25, fontWeight: 700, letterSpacing: "-0.02em", "@media (min-width:1024px)": { fontSize: 24 } },
    h3: { fontSize: 17, lineHeight: 1.3, fontWeight: 700, letterSpacing: "-0.02em", "@media (min-width:1024px)": { fontSize: 20 } },
    // Hero number: 26 phone, 30 desktop.
    h4: { fontSize: 26, lineHeight: 1.15, fontWeight: 700, letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums", "@media (min-width:1024px)": { fontSize: 30 } },
    // Card number: 22/700.
    h5: { fontSize: 22, lineHeight: 1.2, fontWeight: 700, letterSpacing: "-0.02em" },
    h6: { fontSize: 15, lineHeight: 1.3, fontWeight: 700 },
    subtitle1: { fontSize: 14, lineHeight: 1.35, fontWeight: 600 },
    subtitle2: { fontSize: 13, lineHeight: 1.35, fontWeight: 700 },
    body1: { fontSize: 14, lineHeight: 1.45, fontWeight: 500 },
    body2: { fontSize: 13, lineHeight: 1.5, fontWeight: 400, color: colors.muted2 },
    caption: { fontSize: 12, lineHeight: 1.4, fontWeight: 400, color: colors.muted },
    overline: { fontSize: 11, lineHeight: 1.4, fontWeight: 500, textTransform: "none", letterSpacing: 0 },
    button: { fontSize: 14, fontWeight: 700, textTransform: "none", letterSpacing: 0 },
  },
  transitions: { easing: { easeInOut: motion.ease, easeOut: motion.ease, easeIn: motion.ease, sharp: motion.ease } },
});

theme.colors = colors;
theme.radii = radii;
theme.frame = frame;

theme.components = {
  MuiCssBaseline: {
    styleOverrides: `
      ${face("Plus Jakarta Sans", pj400, 400)}${face("Plus Jakarta Sans", pj500, 500)}${face("Plus Jakarta Sans", pj600, 600)}
      ${face("Plus Jakarta Sans", pj700, 700)}${face("Plus Jakarta Sans", pj800, 800)}
      ${face("Host Grotesk", hg400, 400)}${face("Host Grotesk", hg500, 500)}
      html{-webkit-text-size-adjust:100%;text-size-adjust:100%}
      body{-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;font-variant-numeric:tabular-nums;overflow-x:hidden}
      *{-webkit-tap-highlight-color:transparent}
      :focus-visible{outline:2px solid ${colors.ink};outline-offset:2px}
      [tabindex="-1"]:focus-visible{outline:none}
      button,input,textarea,select{font:inherit;color:inherit}
      @media (prefers-reduced-motion: reduce){*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
    `,
  },
  MuiButtonBase: { defaultProps: { disableRipple: true, disableTouchRipple: true } },
  MuiButton: {
    defaultProps: { disableElevation: true, variant: "contained" },
    styleOverrides: {
      root: { borderRadius: radii.pill, height: 46, padding: "0 22px", fontWeight: 700, fontSize: 14, whiteSpace: "nowrap", minWidth: 0, ...press, ...focusRing },
      sizeLarge: { height: 54, padding: "0 28px", fontSize: 15 },
      sizeSmall: { height: 32, padding: "0 14px", fontSize: 12, fontWeight: 600, ...touchArea },
      contained: { "&:hover": { backgroundColor: colors.inkHover }, "&.Mui-disabled": { backgroundColor: colors.stone, color: colors.awayText } },
      outlined: { borderColor: colors.field, color: colors.ink, backgroundColor: colors.paper, "&:hover": { borderColor: colors.field, backgroundColor: colors.well } },
      text: { color: colors.ink, "&:hover": { backgroundColor: colors.well } },
    },
  },
  MuiIconButton: {
    styleOverrides: {
      root: { color: colors.ink, ...press, ...focusRing, "&:hover": { backgroundColor: "rgba(18,18,18,.06)" } },
    },
  },
  MuiPaper: { defaultProps: { elevation: 0 }, styleOverrides: { rounded: { borderRadius: radii.card } } },
  MuiCard: { defaultProps: { elevation: 0 } },
  MuiMenu: {
    styleOverrides: {
      paper: { borderRadius: 18, border: `1px solid ${colors.line}`, boxShadow: "0 16px 40px -12px rgba(18,18,18,.18)", marginTop: 6 },
      list: { padding: 6 },
    },
  },
  MuiMenuItem: {
    styleOverrides: {
      root: { minHeight: 44, borderRadius: 12, fontSize: 14, fontWeight: 500, gap: 10, "&.Mui-selected": { backgroundColor: colors.stone, fontWeight: 700 }, "&.Mui-selected:hover": { backgroundColor: colors.stone } },
    },
  },
  MuiPopover: { styleOverrides: { paper: { borderRadius: 18 } } },
  MuiTooltip: {
    defaultProps: { enterTouchDelay: 300 },
    styleOverrides: { tooltip: { backgroundColor: colors.ink, borderRadius: 999, fontSize: 12, fontWeight: 600, padding: "6px 12px" } },
  },
  MuiBackdrop: { styleOverrides: { root: { backgroundColor: colors.scrim } } },
  MuiDialog: {
    styleOverrides: {
      paper: { borderRadius: 30, boxShadow: "0 24px 60px -20px rgba(18,18,18,.35)" },
    },
  },
  MuiDivider: { styleOverrides: { root: { borderColor: colors.line } } },
  MuiSkeleton: { defaultProps: { animation: false }, styleOverrides: { root: { backgroundColor: colors.stone } } },
  MuiInputLabel: {
    defaultProps: { shrink: true },
    styleOverrides: { root: { position: "static", transform: "none", fontSize: 13, fontWeight: 500, color: colors.muted3, marginBottom: 8, marginLeft: 6, "&.Mui-focused": { color: colors.muted3 }, "&.Mui-error": { color: colors.warnText } } },
  },
  MuiFormHelperText: { styleOverrides: { root: { marginLeft: 6, fontSize: 12 } } },
  MuiOutlinedInput: {
    styleOverrides: {
      root: {
        borderRadius: radii.field,
        backgroundColor: colors.paper,
        fontSize: 16, // 16px on phones: no zoom on focus
        "@media (min-width:600px)": { fontSize: 14 },
        "& fieldset": { borderColor: colors.field, top: 0, "& legend": { display: "none" } },
        "&:hover fieldset": { borderColor: colors.fieldHover },
        "&.Mui-focused fieldset": { borderColor: colors.ink, borderWidth: 1.5 },
        "&.Mui-error fieldset": { borderColor: colors.warnBorder },
      },
      input: { padding: "14px 16px", minHeight: 20 },
      multiline: { padding: "14px 16px", "& textarea": { padding: 0 } },
    },
  },
  MuiSelect: { styleOverrides: { icon: { right: 12 } } },
  MuiCheckbox: {
    defaultProps: { disableRipple: true },
    styleOverrides: { root: { color: colors.field, padding: 10, "&.Mui-checked": { color: colors.ink } } },
  },
  MuiSwitch: {
    defaultProps: { disableRipple: true },
    styleOverrides: {
      switchBase: { "&.Mui-checked": { color: colors.paper }, "&.Mui-checked + .MuiSwitch-track": { backgroundColor: colors.ink, opacity: 1 } },
      track: { backgroundColor: colors.field, opacity: 1, borderRadius: 999 },
    },
  },
  MuiAvatar: { styleOverrides: { root: { backgroundColor: colors.butter, color: colors.ink, fontWeight: 700, fontSize: 13 } } },
  MuiLink: { defaultProps: { underline: "hover", color: "inherit" } },
  MuiTableCell: {
    styleOverrides: {
      root: { borderBottom: `1px solid ${colors.line2}`, fontSize: 14, fontWeight: 500, padding: "8px 12px" },
      head: { fontSize: 12, fontWeight: 400, color: colors.muted, borderBottom: 0, paddingTop: 4, paddingBottom: 6 },
    },
  },
  MuiTabs: { styleOverrides: { indicator: { display: "none" } } },
  MuiChip: { styleOverrides: { root: { borderRadius: 999, fontWeight: 600 } } },
};

export default theme;
