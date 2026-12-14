// LEGACY (v2) tokens, kept only so screens not yet moved to the new design keep rendering. Deleted at the end of the rollout.
// The only place colours, type, radii, spacing and motion values live (DESIGN.md v2 "Tokens" + "MUI theme mapping").
// Components read these through the theme; they never hold hex values of their own.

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

export const SERIF = "Georgia, serif";
