# Design

## Direction
- **Character:** steady, exact, a little warm.
- **World:** a training room — the attendance register, a teacher's pen tick, a punch card.
- **Chrome is quiet.** Neutral surfaces, ink text, one accent. Richness goes into ONE moment per screen (below), never spread over buttons, borders and backgrounds.
- **Signature:** a hand-drawn pen tick (SVG, 2px round stroke, slight overshoot) means "present" everywhere. No wall of green "Present" pills.

## Moments (the only rich visuals)
| Screen | Moment |
|---|---|
| Learner Home | **Attendance card**: a rendered card object (paper texture via subtle noise, soft real shadow, rounded 16) with this month's class days as holes: present = punched hole + tick, late = half-punched, absent = red pen circle, on leave = small blue stamp, no class = blank. The % sits on the card in large type. |
| Admin Today | **Month chart**: one bar per class day (academy %), today highlighted in accent, low days annotated in words. |
| Trainer Roll call | None while marking (speed first). After submit, a one-line confirmation slides up: "Submitted 9:41 · 6 present, 1 late, 1 on leave". |

## Tokens (theme.js is the only source)
- Neutrals (warm graphite ramp): bg `#F6F5F2`, surface `#FFFFFF`, sunken `#EFEDE8`, hairline `rgba(23,23,21,.08)`, text `#171715`, text-2 `#55544F`, text-3 `#6E6D67` (≥4.5:1 on bg).
- Accent: Calibo yellow `#FFC412` (fills only, dark text on it). Accent ink for text on light: `#8A6200`.
- Status (tinted, never saturated fills with white text): present `#1E7B34` / tint `#E3F2E7`; late `#B54708` / `#FEF0E6` (orange, kept clear of the accent ink); absent `#B42318` / `#FBE4E1`; leave `#1A56C4` / `#E6EEFC`; no-class `#6E6D67` / `#EFEDE8`.
- Type: **Google Sans Flex** only (self-host woff2). Sizes 12 / 13 / 15 / 17 / 22 / 28 / 40. Weights 400, 500, 600 (600 only for page titles and names). Tabular numerals everywhere numbers align. No monospace in UI.
- Space: 4px grid. Row height 56 (phone) / 48 (desktop). Card padding 20. Page edge 16 phone / 32 desktop. Gap inside a group < gap between groups.
- Radius: 8 controls, 12 cards, 16 sheets, 999 only for avatars and status chips.
- Elevation: none on resting cards (hairline or tone step). Soft shadow only on floating things (menu, sheet, toast): `0 8px 24px -8px rgba(23,23,21,.18)`.
- Icons: lucide, 18px, 1.5 stroke, colour of their text role.

## MUI theme mapping
`palette.background.default=bg`, `paper=surface`, `text.primary/secondary`, `primary.main=#FFC412` + `contrastText=#171715`, `divider=hairline`. `shape.borderRadius=8`. `typography.fontFamily='"Google Sans Flex", system-ui'`, `button.textTransform='none'`, `button.fontWeight=600`. Override defaults: `MuiButton disableElevation`, `MuiPaper elevation 0 + 1px hairline`, `MuiTableCell` 12px grey sentence-case head with no fill, `MuiChip` tinted status variant, `MuiTabs` → segmented control, ripple off (`disableRipple`) with a 0.97 scale on press instead. Kill every Material tell: no raised buttons, no uppercase, no floating labels on dense forms (labels above), no FAB.

## Components
- Primary button: flat yellow, 48px, radius 12, soft shadow, press scale 0.98 (120ms). No black block under it.
- Roll call row: name (16/600) + one 3-way control P · L · A (32px circles, selected = status tint, unselected = hairline ring). Everyone starts Present; exceptions only.
- Tables: hairline rows, no zebra, no header band, numbers right-aligned.
- Status chip: tint + dark text + 6px dot, only when it differs from the current filter.
- Empty states: one sentence that says what will appear here and the one action.

## Motion (Emil rules)
- 150–250ms, ease-out `cubic-bezier(0.23,1,0.32,1)`. Press 120ms. Nothing animates on page load. Nothing on keyboard actions.
- Allowed: button press, status change cross-fade, sheet/drawer open (300ms drawer curve `cubic-bezier(0.32,0.72,0,1)`), submit confirmation, learner % count-up once per day. `prefers-reduced-motion` → none.

## Never
Gradients, glass, glows, block shadows, emoji, eyebrow labels, uppercase tracked labels, 8-tile KPI grids, letter-code tallies ("6P 1L"), monospace numbers, 75% line, coloured zeros, two yellow buttons on one screen, modal where a sheet or inline works.
