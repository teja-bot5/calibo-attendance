# Design (v2)

## Direction
- **Character:** steady, exact, a little warm. It speaks like a person.
- **World:** a training room: the attendance register, a teacher's pen tick, a punch card.
- **Calm by default.** Near-white ground, ink text, ink pill buttons. Colour comes from three places only: status, batch identity and one yellow accent.
- **One hero per screen, at most.** A soft blurred batch-colour wash with one glass card over it. Everything else is flat.
- **Signature:** a hand-drawn pen tick (SVG, 2px round stroke, slight overshoot) means "present" everywhere. No wall of green "Present" pills.
- Inspo (`docs/inspo/`) is for principles only: serif headlines that talk, ink pills, small dark chips, a floating glass nav, avatar stacks. Never its layouts, images or content.

## Voice in headlines
Page headlines are in the display serif and say the situation the way a colleague would:
"Morning, Priya." · "Who's missing today?" · "3 leaves need you." · "All clear today."
Sentence case, a full stop, no exclamation marks. The subline under it is one line of plain current state.

## Heroes (the only rich visuals)
| Screen | Hero |
|---|---|
| Learner Home | **Attendance card** (glass, over the batch wash): this month's class days as punch holes: present = punched hole + tick, late = half-punched, absent = red pen circle, on leave = small blue stamp, no class = blank, not marked yet = faint dotted ring, still to come = a faint dot; today has the yellow ring. The % (whole course, said in the sentence under it) sits on the card in the serif, with "Approved leave and holidays aren't counted" and the key inside the card. Earlier months sit behind it as a stack; swipe (or the arrows) to go back. |
| Trainer Roll call | None while marking (speed first). The sign bar floats over the register as a glass pill that matches the phone nav (same fill, blur, edge, inset); on desktop it is sticky under the register. After signing, one line slides up: "Signed by Ravi · 9:41". |
| Admin Today | None in glass. Batch circles (completion rings in batch colours) and the month chart carry the screen, flat. Before the 11:00 IST unmarked check, unmarked batches are status (neutral badge), not "needs you". |
| Login | Desktop: a split, an inset panel with the batch-colour wash and one serif line ("Every class, accounted for.") on the left, the form on the right. Phone: the wash panel on top, the form below. Other auth screens stay plain. |
| Reports | The report's batch wash with one glass card: the % in the serif, the "attended of counted" sentence and four counts. Batch-wise (no single batch) uses the same card flat. Daily has no % and stays a flat strip. |

## Tokens (theme.js is the only source)
- **Neutrals:** bg `#F7F7F4`, surface `#FFFFFF`, sunken `#EDEDE8`, hairline `rgba(20,20,19,.08)`, text `#141413`, text-2 `#52524D`, text-3 `#6B6B66` (≥4.5:1 on bg and white).
- **Ink:** `#141413` (hover `#2E2E2B`), white text on it. Primary buttons, active nav pill, selected segment, metadata chips.
- **Accent:** Calibo yellow `#FFC412`, dark text on it. Only: today's ring, count badges that wait on you, the hold-to-sign fill, the unread badge. Accent ink for text on light: `#8A6200`.
- **Status** (tinted, never saturated fills with white text): present `#1E7B34` / `#E3F2E7`; late `#B54708` / `#FEF0E6`; absent `#B42318` / `#FBE4E1`; on leave `#1A56C4` / `#E6EEFC`; no class `#6B6B66` / `#EDEDE8`.
- **Batch identity** (six, fixed by batch id, repeating after six; each ink ≥4.5:1 on white and bg): violet `#6B46D9`, teal `#0B7A75`, magenta `#B02E76`, sky `#0A6FA8`, olive `#5F7310`, slate `#4F5D75`. Each has a light wash colour for the blurred hero. Used for a batch's dot, ring and wash, and always beside the batch's name: colour never carries meaning alone.
- **Type:**
  - **Instrument Serif** (self-hosted woff2, 400) for page headlines (h1: 36/40 phone, 48/52 desktop) and the one hero number (64 phone, 88 desktop). Nothing else.
  - **Google Sans Flex** (self-hosted woff2) for all UI. Sizes 12 / 13 / 15 / 17 / 22 / 28 / 40. Weights 400, 500, 600. Tabular numerals wherever numbers align. No monospace.
- **Space:** 4px grid. Row height 56 (phone) / 48 (desktop). Card padding 20. Page edge 16 phone / 32 desktop. Gap inside a group < gap between groups.
- **Radius:** controls (inputs) 12, cards 20, sheets 28; pills 999 for buttons, chips, segments, nav and avatars.
- **Elevation:** none on resting cards (hairline or tone step). Soft shadow only on floating things (menu, sheet, toast, nav, the glass hero).
- **Icons:** lucide, 18px (20 in the phone nav), 1.5 stroke, colour of their text role.

## Glass
- Three uses only: the phone's floating nav, the roll-call sign bar (it floats like the nav), and the one hero card. Fill `rgba(255,255,255,.58)`, `backdrop-filter: blur(28px) saturate(160%)`, a white 1px edge, a soft long shadow.
- Never on lists, tables, forms or sheets. Without backdrop-filter support it falls back to a near-opaque white card.

## Components
- **Primary button:** ink pill, white label, 52px, flat. Press scale 0.98 (120ms). One per screen.
- **Secondary:** white pill with a hairline ring, or a text button.
- **Hold to sign:** the ink pill; holding fills it left to right in yellow with the label in ink.
- **Navigation:** phone: floating glass pill 12px above the bottom edge, every item icon over label, active = ink pill. Desktop: sidebar on the ground, same pills, active = ink pill.
- **Chips:** small ink chips for metadata ("8 learners", a batch with its dot). Status chips are tints with a 6px dot, shown only when they differ from the screen's filter.
- **Segmented pills** (2–4 choices): sunken pill track, selected = ink pill.
- **Count badge** beside a section title (neutral) or on a row that waits on you (yellow).
- **Avatar stacks** for groups of people (initials, no photos), with the names written beside them.
- **Batch circle:** a completion ring in the batch colour around marked / expected; a tick when complete; a dashed grey ring on a day with no class.
- **Roll call chip:** name pill, white with a hairline ring; once = late tint, twice = absent tint. Everyone starts present; exceptions only.
- **Tables** (`DataTable`): from 1024px a real table, hairline rows, no zebra, no header band, sticky header, numbers right-aligned, a row opens its record in a side sheet. Below 1024px the same rows are cards. Selection adds checkboxes and a bar of bulk actions.
- **Filters** (`FilterBar`): the main filter (segments, search) stays inline; secondary filters move into a "Filters · n" sheet on phone.
- **Sheets:** every detail, form and confirm is a `Sheet`: a bottom sheet on phone, a side panel on desktop, actions pinned (primary last on desktop, first-from-the-bottom on phone), Cancel beside the primary.
- **Tags:** `waiting` (yellow) for what waits on someone (pending leave, open request); `leave` for approved leave; neutral for decided, rejected, cancelled and resolved.
- **Charts:** real axes with labels (0–100% on the y axis, dates on the x axis), hairline gridlines. Bars are thin (6px phone, 10px from 600px) with rounded tops in a light neutral; only the selected day (by default the latest marked day) is in ink. Today's date label is bold; no yellow in the chart.
- **Empty states:** one sentence that says what will appear here and the one action.

## Layout
- Content is capped at 1200px and sits left of centre: the leftover width splits one third left, two thirds right, the same on every screen.
- Page padding 16 phone / 24 tablet / 32 desktop. With the phone nav showing, every page ends with `layout.clearNav` (nav height + gap + safe-area inset + 16px) so nothing sits under the nav; toasts sit above it.
- Phone: one column, 44px tap targets, 16px inputs. From 1024px: two columns where a list has a summary or a side list, tables instead of cards, the sidebar instead of the bottom nav; controls drop to 40/36px.

## MUI theme mapping
`palette.background.default=bg`, `paper=surface`, `primary.main=ink` + `contrastText=#FFF`, `divider=hairline`. `shape.borderRadius=12`. `typography.fontFamily='"Google Sans Flex", system-ui'`, `h1` and `hero` in Instrument Serif, `button.textTransform='none'`, `button.fontWeight=600`. Overrides: `MuiButton` pills, no elevation; `MuiPaper` elevation 0 + hairline; `MuiTabs` → segmented pills; `MuiChip` `status` and `meta` variants; `MuiListItemButton` → nav pills; ripple off everywhere, a 0.97 press scale instead. No raised buttons, no uppercase, no floating labels on dense forms, no FAB.

## Motion (Emil rules)
- State only. 150–250ms, ease-out `cubic-bezier(0.23,1,0.32,1)`. Press 120ms. Nothing animates on page load. Nothing on keyboard actions.
- Allowed: button press, nav pill and segment change, status change cross-fade, sheet/drawer open (300ms, `cubic-bezier(0.32,0.72,0,1)`), the month card stack moving to another month (drag follows the finger), the sign confirmation, the learner % count-up once per day. `prefers-reduced-motion` → none.

## Never
Fake photos or illustrations of people, neon glow, gradients on buttons, glass anywhere but the nav and one hero, blur on lists or tables, block shadows, emoji, eyebrow labels, uppercase tracked labels, 8-tile KPI grids, letter-code tallies ("6P 1L"), monospace numbers, a 75% line or any target or "classes you can miss", coloured zeros, two primary buttons on one screen, the serif in UI text, a modal where a sheet or inline works.
