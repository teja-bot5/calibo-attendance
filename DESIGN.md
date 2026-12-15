# Calibo AI Academy · Attendance & Leave · Design system

The design the app is built to. The code follows it in `frontend/src/theme.js` (tokens) and `frontend/src/ui/` (components). Screenshots of every screen are in `docs/screenshots/`.

---

## 1. Direction in one line

Layout inspired by the Coinview dashboard: the app fills the whole window, a dark collapsible sidebar on the left, one white page, a pale-blue hero card with a chart, pastel cards that mean something, a clean table and one dark action card. On phone the same pieces stack, with a dark pill tab bar at the bottom.

Two exceptions are kept from earlier rounds because they were approved:
- **Sign in, forgot password, set password:** a big green fluid-gradient card on top with a white form below (Host Grotesk font). This is the only place the gradient is a whole surface.
- **Profile:** the "Olivia" card. It has a green gradient banner (146px on phone), an avatar overlapping the banner, a role pill, a stats row and a "Contact" bar with an arrow circle.

## 2. Hard rules (do not break)

- Attendance % = (Present + Late) ÷ (Present + Late + Absent). Approved leave, holidays, pending-leave days and unmarked days are excluded.
- **Never** show a minimum-attendance line, a "you can skip X classes" counter, a danger meter, or red "at risk" text. Every % is the same ink colour (71% looks exactly like 100%).
- Status words are the same for everyone: **Present / Late / Absent / On leave** (never "Here", "Away" or "In"). Wherever marks or status fills show, the `StatusLegend` line sits under them ("On leave = approved leave, doesn't count against you").
- Every % is a whole number ("89%", never "91.7%"): `pctText` in `theme.js`.
- "Apply for leave" appears only on the learner's Overview and Leave pages. Sign out appears only in the avatar menu (and on the forced set-password screen, which has no menu).
- Never use purple gradients, blobs, emoji icons, glass on cards, or 4 identical KPI cards.
- Roll call: everyone starts as **Present**. The trainer only taps the exceptions. Learners on approved leave are **locked** ("On leave" tag with a lock).
- The trainer edit window is 3 days (a setting). After that, the trainer sends a correction request and the admin fixes it with a required reason, and the fix goes to the audit log.
- Numbers must agree across screens (see section 8).

## 3. Tokens

### Colour
| Token | Hex | Use |
|---|---|---|
| sky | #E5F1FD | quiet pale-blue fill |
| paper | #FFFFFF | main panel, phone screen |
| ink | #121212 | text, primary buttons, filled "P" |
| ink2 | #1E1E1E | sidebar, dark action card, phone tab bar |
| muted | #7C7C78 | labels, table headers |
| muted2 | #55554F | secondary text on pastel cards |
| line | #EDEDEA / #F2F2F0 | card borders, row dividers |
| stone | #F2F2F0 | circle buttons, absent fill, segmented background |
| blue | #E2EFFC | hero card (chart card), summary cards, day detail |
| blueLine | #C9DDF3 | dividers inside blue cards |
| chart | #5DA9F2 line / #B8DBFD fill & bars | charts |
| mint | #D6EDDA | Present / done |
| butter | #F5F0D8 | Late / waiting / logo tile |
| lavender | #E5DEF0 | Leave |
| skyBtn | #BFE0FF | the one button on a dark card |
| green text | #2E9E5B | status text "Present", "Approved", "Done 9:45", "Active" |
| amber text | #C27A12 | "Late · 9:41", "Waiting", "Not marked" |
| grey text | #8A8A86 | "Absent", "Locked", "Closed" |
| late mark | #D98A1C | half-filled circle |
| leave mark | #7B6FD0 | crescent |
| warning | #E8693B border, #FFF6F1 fill, #B4532A text | holiday-affects-marked-days, CSV rejected rows, notification dot |

### Type
- UI: **Plus Jakarta Sans** 400/500/600/700/800 (fonts in `assets/`).
- Sign-in family screens: **Host Grotesk** 400/500.

| Role | Size / weight | Letter spacing |
|---|---|---|
| Page title (desktop) | 34–36 / 800 | -0.02em |
| Page title (phone) | 28 / 800 | -0.02em |
| Section title | 22–24 desktop, 19 phone / 700 | -0.02em |
| Hero number | 30 desktop, 26 phone / 700 | -0.02em |
| Card number | 22 / 700 + word 600 ("2 days", "1 late") | |
| Body / table cell | 14 / 500 (names 600) | |
| Label / sublabel | 12–13 / 400 muted | |

### Shape
- No frame, backdrop or inset: the app fills the window. Sidebar ink2, collapsed 72px (icons), expanded 240px (icons + labels), 200ms width animation. The page is white with padding 24–48.
- Cards: radius 24 (desktop), 22 (phone). Pastel cards have padding 18.
- Pills: radius 999. Dropdown pill height 36, border 1px #E3E3E0, 13/500 text. Primary pill = ink background, white text.
- Circle buttons: 44 (desktop), 40 (phone), stone background.
- Icon square (table rows): 36–40, radius 10, ink background, white 2px-stroke line icon.
- Primary buttons: 52–56 high (full-width on phone), 42–48 in cards/modals.
- Phone tab bar: 72 high pill, ink2, 16px from the edges, 24px from the bottom. The active tab is a 52px butter circle with an ink icon.

### Icons
Thin line icons, 24 viewBox, stroke 1.8–2, round caps (any Lucide icon is fine: layout-grid, calendar, leaf, user, users, layers, check, inbox, bar-chart, settings, search, bell, log-out, lock, chevron-down). No emoji.

### Status marks (`PhaseMark` component)
| Status | Mark |
|---|---|
| Present | filled ink circle |
| Late | amber ring with the left half filled |
| Absent | short grey horizontal line |
| Leave | lavender crescent |
| Waiting / to come | dotted grey ring |
| Declined | grey × |

The marks are SVGs in `frontend/src/ui/`.

## 4. Components

1. **AppFrame:** full width and height of the window (no frame, inset or backdrop). Left sidebar (≥ 600): logo tile in butter with the black mark (+ "Calibo" when expanded), a collapse/expand toggle at the top, then the nav (icon + label; active = butter pill). Expanded/collapsed is remembered on laptops; tablets always start collapsed and expand over the page with a scrim. No sign out in the sidebar.
   - **Header row:** page title and optional dropdown pills, then (right) search and bell circle buttons and an avatar pill (photo or initials + name + chevron). The avatar menu holds Profile, Change password and Sign out: the only place to sign out.
2. **HeroCard (blue):** label, big number, one-line explanation, then a chart (an area line with a dark tooltip pill such as "Nov · 93%", or bars with % on top). Range tabs 1W/1M/3M/6M/ALL along the bottom. ⋮ at the top-right.
3. **PastelCard ("asset" card):**
   - Number + word on top, sublabel under it.
   - A 44px white rounded square with a PhaseMark bottom-left, a tiny note bottom-right, and ⋮ at the top-right.
   - Colour = meaning (mint/butter/lavender/stone). On phone, cards are 148px wide in a horizontal scroll.
4. **DataTable:** a light header row (12px muted), 52–58px rows, a thin divider, and the first column as icon square or initials avatar + name + sublabel. Status is coloured **text** (not chips). Row actions are small pills (Approve dark / Decline outline / Revoke / Reset password).
5. **DarkActionCard:**
   - Bold white headline with one word inside a straight outlined pill (no tilt) ("Need a (day) off?", "Roll call for (B09)…").
   - Thin line-art rectangles in the corner, one sky button, and a lighter "shadow card" strip under it.
   - Use it only for a real next action.
6. **Segmented P/L/A:** an outlined pill with 3 slots. Selected: P = ink with white text, L = butter, A = stone. Desktop rows can use the word version (Present/Late/Absent).
7. **LockedTag:** a lavender pill with a lock icon, "On leave".
8. **SubmitBar (phone):** a white card with 24 radius, a soft shadow and a 1px border, pinned above the bottom. A white gradient fades the list under it. Left: counts ("26 P · 2 L · 1 A · 1 leave") + a small line. Right: a dark pill (Submit / Save; greyed when there are no changes).
9. **Banner:** a rounded 18px strip (blue = info/countdown, stone = locked) with a white icon square, title, subline and optional chip.
10. **BottomSheet / Modal:** white, radius 28–30, a grabber, 0.25–0.35 ink scrim. Examples: Conflict ("Ravi saved a newer version", with a diff list and Review changes / Keep mine), Correct attendance (required reason), Temporary password (shown once + Copy), Install.
11. **Toast:** an ink2 rounded bar with a mint check circle, a message and a sky "Undo".
12. **States:**
    - **Loading:** skeleton blocks in the same shapes (blue hero, pastel cards at 60% opacity, rows).
    - **Empty:** a friendly title, one line of text and one primary action.
    - **Error:** an outlined card with a retry icon, title, reassurance, Try again + Last saved view, and an error code line.
13. **ProfileCard (Olivia):** described in section 1.
14. **StatusLegend:** Present · Late · Absent · On leave as marks (or fills on the calendar), plus the one-line On leave note; `unmarked` adds "Not marked" for grids. Used on learner Overview and Calendar, roll call and the admin attendance month grid.
15. **Session row / Next session card:** date block (weekday + day), title, time span, kind chip (Class and Revision stone, MasterClass ink with a sparkle, Office day sky with a building icon), topics as stone pills on the Next session card.

## 5. Breakpoints (fluid, every width from 320 to 2560 works)
- **< 600 (every phone):** stacked sections, horizontal-scroll pastel cards, dark pill tab bar (4 tabs per role), bottom sheets. 360 and below: 136px pastel cards and short labels.
- **600–1023 (tablets in portrait, split-screen laptops):** the sidebar starts collapsed (72px) and expands over the page. Content in 2 columns where it fits, tables full width below. Sheets become centred modals; no bottom tab bar.
- **1024 and wider:** the sidebar at the width the person last chose (240px expanded by default), content up to 1760px and centred; columns grow, no new elements.
- Tables become cards below 600 and drop low-priority columns at 600–1023. Long names wrap or truncate. Phone landscape stays usable. Touch targets are at least 44px; phone inputs are 16px.

## 6. Navigation per role

| Role | Phone tabs | Sidebar |
|---|---|---|
| Learner | Overview · Calendar · Leave · Profile | Overview, Calendar, Leave, Profile |
| Trainer | Overview · Roll call/History · Approvals (✓) · Profile | Overview, Roll call, Sessions, Approvals, Reports, Profile |
| Admin | Today · Calendar · Leaves · Profile (phone is a light companion) | Today, Batches, Sessions, Learners, Trainers, Holidays & class days, Attendance, Leaves & requests, Reports, Rules & settings |

## 7. Screen map (route → what's on it)

**Everyone**
- `/login`: email/username, password with Show, Forgot password link, one "Sign in" pill with the arrow circle inside.
- `/forgot`: send a reset link (works once, expires in 30 min), plus an "Ask the admin" link.
- `/forgot/sent`: resend countdown.
- `/set-password`: first sign-in with a temporary password; rule checklist.
- Install: Add to Home Screen sheet (PWA). App icon: butter tile with the black mark.

**Learner**
- `/learner`: attendance hero (%, "7 of 8 class days", chart), This week cards (Present / Late / On leave) + legend, Next session card (kind, time, title, topics, who posted), Coming up list, "Need a day off?" card.
- `/learner/calendar`: month grid where each day is filled with its status colour (+ mark), legend, selected-day card (status, class, batch, time, trainer).
- `/learner/leave`: summary cards (approved / waiting / declined), days-taken card, requests table (+ cancel while waiting), Apply action.
- `/learner/leave/new`: date range (From → To + day strip), "covers N class days", Full / First half / Second half, reason, optional document link, "Goes to Priya R. and the admin", Send request → toast.
- `/learner/profile`: Olivia card, leave history, contact, change password.
- States: loading, empty (first class not yet), error, no leave yet (+ toast).

**Trainer**
- `/trainer`: attendance hero for my batches, my batches today (done / due / tomorrow), leave requests table with Approve/Decline, "Roll call for B09 at 2:00" dark card.
- `/trainer/roll-call`: batch + date pickers, counts, Mark all present, P/L/A rows, locked leave rows, SubmitBar (desktop: summary card with Submit and the edit-window note).
  - submitted, with countdown banner ("Edits close Sun 13 Dec, 9:30 · 2d 23h").
  - conflict sheet.
  - window closed, controls disabled, "Ask admin".
- `/trainer/history`: per day, P·L·A, who marked it and when, Editable / Locked / Ask admin.
- `/trainer/batches/:id`: batch % and learners with %.
- `/trainer/leaves(/:id)`: details, past leave, a **note** to the learner, Approve / Reject.
- `/trainer/requests`: ask the admin to fix a day (learner, from → to, reason); sent list.
- `/notifications`: includes the 11:00 "roll call still not done" reminder.
- `/trainer/sessions`: the admin Sessions screen scoped to their batches; post to one or several of them; college-wide posts open read-only.
- `/trainer/reports`: the admin Reports desk, scoped by the API to their batches and learners.
- `/trainer/profile`: Olivia card, change password, notifications, reports.

**Admin**
- `/admin`: day-by-day academy strip (no KPI row), Needs you (not marked / leave waiting / requests), today's batches table, 11:00 reminder card with Nudge.
- `/admin/batches`: table incl. a closed (read-only) batch, detail panel (trainers assign/remove, class days with "effective from", previous schedule, Edit / Close).
- `/admin/sessions`: week picker, batch filter, sessions by day; "Post session" sheet: Post to (batches or all batches of a college), kind (Class / Revision / MasterClass / Office day), date, times, title, topics, details.
- `/admin/learners`: batch tabs with counts, College pill (only when there is more than one college), bulk select bar (Transfer / Reset password / Deactivate), CSV import result (added, rejected rows + reasons, download rejected), transfer card (keeps history).
- `/admin/trainers`: table + "temporary password shown once" modal.
- `/admin/holidays`: month calendar (holiday for all or one batch, extra class day), Add a day form, warning "This affects 2 marked days".
- `/admin/attendance`: By day / By learner / By month / Audit log; correction modal with a required reason; audit entries before → after.
- `/admin/leaves`: Waiting / Approved / Rejected / Revoked / Cancelled; Approve / Reject / Revoke; requests column (corrections, password reset).
- `/admin/reports`: search (name or code), batch / month / day filters, summary card (overall %, best and lowest batch, class days), learner drill-down (day by day), CSV + Excel.
- `/admin/settings`: edit window stepper, late grace hint, class start per batch, who approves leave (server setting, read-only), reset any password.

## 8. Sample data used in the design mockups

The app itself shows real data from the API (and `backend/seed.py` for the demo). These numbers only kept the mockups consistent.

- Today = **Thu 10 Dec 2026**. December class days so far for B07: 1, 2, 3, 4, 7, 8, 9, 10 (8 days). Fri 25 = Christmas (all batches), Thu 31 = Year end (B04 only), Sat 19 = extra class for B07.
- **Learner** Sravani Gutta (SG), GenAI · B07: 88% (7 of 8). Late Thu 10 at 9:41 (marked by Priya), Absent Wed 9, leave Fri 11 approved, ½-day request Fri 18 waiting.
- **Trainers:**
  - Priya Rao: B07, B09, B11, 82 learners.
  - Ravi Kumar: B07 co-trainer, B12.
  - Sneha Reddy: B04.
- **Admin:** Anitha S.
- **Batch totals for December:**

| Batch | P | L | A | Leave | % |
|---|---|---|---|---|---|
| B07 | 196 | 18 | 21 | 5 | 91% |
| B09 | 180 | 19 | 24 | 1 | 89% |
| B11 | 84 | 4 | 6 | 2 | 94% |

  Overall: 91% for Priya's batches; the academy is 90%.

## 9. Motion (keep it small)
- Buttons scale to 0.97 on press.
- Sheets slide up 240ms ease-out.
- Toasts slide up and auto-hide after 4 s.
- The hero number counts up once on first load.
- Respect prefers-reduced-motion.

## 10. Where it lives in the code
- `frontend/src/theme.js`: MUI theme with these tokens, plus `statusLabel`, `statusTone`, `statusFill`, `LEAVE_NOTE` and `pctText`.
- `frontend/src/ui/`: AppFrame, PhaseMark, PastelCard, HeroCard, DataTable, DarkActionCard, segmented P/L/A, sheets, toasts and states.
- `frontend/src/assets/`: fonts (Plus Jakarta Sans, Host Grotesk), the sign-in gradient and the logo.
- `docs/screenshots/`: every screen at 390×844 and 1440×900.
