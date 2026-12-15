# Integration notes: layout, sign-in, profile, sessions (paused 15 Dec 2026)

Work from the "A1–A5" brief. It was stopped on request after A1. Nothing is pushed.

## Done and committed

| Commit | What |
|---|---|
| `e32ab60` | **Part 0: Brevo + CI.** `services/mailer.py` sends through the Brevo HTTP API when `BREVO_API_KEY` is set, else SMTP, else it only logs. `MAIL_FROM` replaces `SMTP_FROM` (the old name still works). A failing provider no longer breaks forgot-password: same reply, error logged. `.github/workflows/ci.yml` runs `alembic upgrade head` on an empty DB, `pytest -q`, then `npm ci && npm run build`. `render.yaml`, `.env.example` and README updated. New `tests/test_mailer.py` (4 tests). `pytest -q`: 98 passed. |
| `cf70920` | **A1: layout shell.** No dark frame, inset or sky backdrop: the app fills the window. Sidebar (≥ 600px) is 72px collapsed or 240px expanded, with a toggle at the top and a 200ms width animation (none with reduced motion). Laptops remember the choice in `localStorage["calibo.sidebar"]` (try/catch). Tablets start collapsed and expand over the page (scrim, Esc closes). Phones keep the tab bar. The width is exposed as the CSS var `--side-w`, used by SubmitBar and side sheets. Sign out was removed from the sidebar and from the three Profile pages; it now lives only in the avatar menu (Profile, Change password, Sign out). The admin "Requests" sidebar item became `parent: "leaves"`, as agreed with the admin/trainer session, which is merging Requests into Leaves & requests. Theme tokens `frame.inset/pad/rail/railHybrid` were replaced by `frame.side/sideOpen/sideMs/gap`. DESIGN.md §1, §3, §4.1, §5 and §6 updated. Checked at 375, 768 (collapsed and expanded), 1440 (both states) and 1920: no sideways scroll, no console errors. `npm run build` clean. |

The "bugs + phone polish" part of the earlier prompt was **not** done. Its text wasn't available in this session, so only the Brevo and CI parts, which could be inferred, were done.

## Half-done

- **A2: sign-in pages.** Nothing edited yet. Findings from comparing `design/png/V5LoginDesk.png` with the current build at 1440×900:
  - The card should be 700px wide (x 20–720), so the grid column should be 50%, not 48.6%. The form then sits at x 880–1280.
  - The title is about 44px, with the sub about 16px below it.
  - Fields are 52px high, not 54. The gaps should be about 25px from a field to the next label, 17px to the button and 29px from the button to "Forgot password?".
  - "Need help?" should sit at top 56 / right 56.
  - The logo should be slightly bigger (about 30px tall) and lighter.
  - The phone needs a visible "Welcome back" heading. The card should be about 40% of the height (currently `tall` = 63dvh), with the button well above the fold at 375×667. At the moment the Sign-in button is at the very bottom of 375×667.

  Files: `frontend/src/ui/Auth.jsx` and `frontend/src/pages/auth/Login.jsx`.

## Not started

- **A3: profile photo and banner.** Plan: new nullable columns on `users` (avatar/banner bytes + mime + updated_at), an Alembic migration, `PUT/DELETE /api/me/avatar|banner` (≤ 300 KB, jpeg/png/webp), `GET /api/users/{id}/avatar|banner` with cache headers, and tests (size, type, only your own). Frontend: crop sheet (1:1 at 256px, 3:1 at 1200px, JPEG about 80%), replace `Initials` with an avatar that falls back to initials, and remove "Apply for leave" from the admin and trainer profiles.
- **A4: sessions feed.** Plan: a `Session` model (college, batch nullable, type CLASS/REVISION/MASTERCLASS/OFFICE_DAY, date, start/end, title, topics, details, created_by), `batches.college` (default "Dhanekula Institute of Engineering and Technology"), CRUD for admins and the batch's trainers, learner read scope, migration and tests. Screens: a learner Overview "Next session" card and "Coming up" list, a trainer screen to post/edit sessions, and an admin Sessions page (new sidebar item after Batches).
  - Agreed with the admin/trainer session: it will add the College filter pill to `pages/admin/Batches.jsx` and `Learners.jsx` once the backend field lands. Send it the field/query names (`college` on batch JSON, `?college=` on list endpoints).
- **A5: labels.** Present / Late / Absent / On leave for every role (replace "Here"/"Away"), with a one-line legend wherever marks are shown. "Apply for leave" should appear only on the learner's Overview and Leave pages. This touches `lib/labels.js`, the `statusLabel` in `theme.js` and the learner pages. DESIGN.md §2 ("Learners see Away") must change with it.

## Working alongside the other session

At the time of writing, another session ("Admin and trainer frontend refinements") owns `pages/admin/*` (except `Profile.jsx`), `pages/admin/_parts/*`, and trainer `Today`, `RollCall`, `History`, `MyBatches`, `EditRequests` and `useRollCall.js`. Its uncommitted edits to `pages/admin/Today.jsx` and `Learners.jsx` were left alone. Stage files by name; never `git add -A`.

---

# Integration notes: admin and trainer refinements (paused 15 Dec 2026)

Brief: six items (admin Today, Learners, Leaves & requests, Reports, admin clutter pass, trainer spacing). Stopped on request after items 1 and 2. Nothing is pushed. Only `pages/admin/Today.jsx`, `pages/admin/Learners.jsx` and this file were changed.

## Done and committed

- **1. Today: nudge in one line.** The big dark card ("Roll call isn't done for B004 and 2 more…" plus a paragraph) is now a slim ink strip above "Today's batches": "4 batches not marked yet" on the left and the sky "Nudge trainers" button on the right. It uses the same tokens as `DarkActionCard` (`ink2`, `skyBtn`, `banner` radius). The "Needs you" sublines are one short line each ("Roll call due", "From 16 Dec", "1 fix · 1 password"). The requests card's ⋮ now opens `/admin/leaves?tab=corrections`. **That tab does not exist yet (item 3)**, so for now it lands on the Leaves screen. Checked at 375 and 1440 with no sideways scroll and no clipped text. The 768 screenshot was taken but not reviewed.
- **2. Learners: grouped by batch, simpler import.**
  - Batch tabs (chips) with counts, "All · 36" first, then one per batch, plus "No batch · n" when someone has none. The tab is kept in `?batch=`. The list is fetched once per status and search, then split on the page, so every count matches the search. The Batch column hides when one batch is picked.
  - Import CSV opens a side panel with only the title "Import learners", one line "Columns: name, email, mobile, batch", a "Download sample CSV" link (built in the browser from the first active batch's code) and one **Import** button. The button opens the file picker and imports straight away. The paste box and the "batch for rows without one" field are gone; the CSV's `batch` column covers that.
  - The blue "Add a whole batch at once" card is gone; the result card appears only after an import. Import CSV now shows on phone too.
  - Checked at 375 and 1440 (also the panel at 1440).
- `pytest -q`: 98 passed. `npm run build`: clean.

## Things to look at

- At 1440, on long pages such as Learners, the full-page screenshot showed the sidebar covering the left about 100px of the content (the page title read "arners"). Today did not do this. I did not find the cause. It could be the new frame (`AppFrame` / `--side-w`) or something in the page. Whoever owns the frame should check it at 1440 on `/admin/learners`.
- Phone (375): the Learners batch chips wrap onto four rows. A one-row horizontal scroll, or shorter labels (batch code), would be tidier.

## Not started

- **3. Leaves & requests as tabs:** "Leave requests (n) · Correction requests (n) · Password requests (n)", each with a one-line explanation. Planned in `pages/admin/Leaves.jsx`, with the tab in `?tab=leave|corrections|passwords` (Today already links to `corrections`). `pages/admin/Requests.jsx` should become a redirect to `/admin/leaves?tab=corrections`. `nav.js` already has `requests` as `parent: "leaves"` (done by the other session).
- **4. Reports:** search (learner name or code), batch and month filters, a learner drill-down (row → that learner's month), CSV/Excel kept, and a summary card with overall %, best and lowest batch, and total class days. The shared `pages/shared/Reports.jsx` is used by trainers too, so the plan was to build the admin version inside `pages/admin/Reports.jsx` (reusing the shared report endpoints) rather than editing the shared file.
- **5. Admin clutter pass** on Batches, Trainers, Holidays, Attendance and Rules: no paragraph longer than one line, no duplicate titles.
- **6. Trainer refinements** (Today, RollCall, History, MyBatches, EditRequests): spacing, no truncated text, check at 375/768/1440/1920.
- **College filter** (agreed with the other session): add a College dropdown pill to `Batches.jsx` and `Learners.jsx` once `college` is on the batch JSON and `?college=` is on the list endpoints.

## How I checked

My own backend on port 8011 with a scratch SQLite DB (`DATABASE_URL=...`, `seed.py --reset`) and my own Vite on 5181 with `VITE_API_URL=http://localhost:8011` (the local `.env.local` points to 8001). Playwright screenshots used `?role=admin`. The other session's servers were not touched.

---

# Integration notes: sessions + college (15 Dec 2026)

Brief: `batches.college`, a Session model with CRUD and scope, admin and trainer Sessions pages, and the learner Overview "Next session" card. Owned files only. Nothing is pushed.

## Done and committed

- **Backend** (`0c6e18c`):
  - `batches.college` (default "Dhanekula Institute of Engineering and Technology"). It is on the batch JSON, can be set on create and PATCH, and `GET /api/batches?college=` filters by it (case-insensitive).
  - New table `class_sessions` (`app/models/sessions.py`, `ClassSession`, `SessionType` = CLASS | REVISION | MASTERCLASS | OFFICE_DAY). Migration `b7e2d4c8a915` (after `a1c4e9f2b7d3`) adds both. Checked: up, `alembic check` (no drift), down, up.
  - `/api/sessions`:
    - `GET ?start&end&batch_id&college&type`: earliest first; the default window is today plus 5 weeks.
    - `GET /{id}`
    - `POST`: `batch_ids: [..]` creates one row per batch. `all_batches: true` + `college` (admin only) creates one row with `batch_id = null`.
    - `PATCH /{id}` and `DELETE /{id}`
  - Scope:
    - Admin: everything.
    - Trainer: their own batches, plus the all-batch posts of their batches' colleges. Those all-batch posts are read-only for trainers (403); another batch's row returns 404.
    - Learner: read only. Their current batch's sessions plus their college's all-batch posts.
    - Every row carries `can_edit` for the caller.
  - `tests/test_sessions.py`: 7 tests. `pytest -q`: 105 passed.
- **Frontend**: `pages/admin/Sessions.jsx` (it exports `SessionsScreen`), `pages/trainer/Sessions.jsx` (the same screen with `role="trainer"`) and `pages/learner/Home.jsx`. "Your classes" is replaced by "Next session" and "Coming up". The This-week cards say Present / Late / On leave. "Apply for leave" stays.

## Needed at integration (I may not edit these files)

1. `backend/app/main.py`: add `sessions` to the `from app.routers import (...)` list and `app.include_router(sessions.router)` after `holidays`. **Until then `/api/sessions` is 404 in the real app**; the tests mount the router themselves, and that becomes a no-op once main.py does it. The learner Overview shows a quiet "Sessions can't be loaded right now" line until then.
2. `frontend/src/screens.js`:
   ```js
   "admin/sessions": lazy(() => import("./pages/admin/Sessions")),
   "trainer/sessions": lazy(() => import("./pages/trainer/Sessions")),
   ```
3. `frontend/src/nav.js` (import `CalendarClock` from lucide-react). Admin: after `batches`. Trainer: after `roll-call`.
   ```js
   { path: "sessions", label: "Sessions", icon: CalendarClock, rail: true },
   ```
   Phones keep 4 tabs. Admins and trainers reach Sessions from the sidebar; on phone, link it from the Profile list if wanted.
4. Learner list `?college=`: this edit to `routers/learners.py` and `services/people_service.py` was outside my files, so it is not done. Lines to add:
   - Router `list_learners`: add the param `college: str | None = None` and pass `college=college` to `svc.list_learners`.
   - Service `list_learners(..., college: str | None = None)`:
     ```python
     if college:
         stmt = stmt.where(Learner.id.in_(
             select(LearnerBatch.learner_id).join(Batch, Batch.id == LearnerBatch.batch_id)
             .where(LearnerBatch.end_date.is_(None), func.lower(Batch.college) == college.strip().lower())))
     ```
5. College filter pill (admin/trainer session): `college` is now on batch JSON and `GET /api/batches?college=` works.
6. `seed.py` (optional, for the demo): post a few sessions through `session_service.create_sessions`, e.g. Mon/Wed/Fri CLASS 09:30–12:30 per batch, and Saturday REVISION + MASTERCLASS 14:00–16:30 for all batches.
7. If another branch adds a migration on top of `a1c4e9f2b7d3`, there will be two heads. Point one at `b7e2d4c8a915`.
8. Labels: Home now hard-codes Present / Late / On leave in the This-week cards. Once `ui/StatusLegend.jsx` (another session) lands, the cards can use it.

---

# Integrated (15 Dec 2026)

All "Needed at integration" items above are done; nothing is pushed.

- Alembic has one head (`b7e2d4c8a915`); no merge migration was needed. The local `backend/calibo.db` had been built by `seed.py` (`create_all`, no `alembic_version`), so it was stamped at `7c5342eea5d3` and upgraded to head. Run `alembic upgrade head` before `seed.py` so a new DB is stamped.
- `/api/sessions` is registered in `main.py`; admin and trainer Sessions routes and sidebar items are in.
- `trainer/reports` uses `pages/trainer/Reports` (the admin desk); the unused `pages/shared/Reports.jsx` is deleted.
- `GET /api/learners?college=` works (test in `test_sessions.py`); the admin Learners page passes `?college=` and shows a College pill only when batches span more than one college. Batches has no College pill yet.
- `pct()` = `pctText`: whole numbers everywhere.
- Labels: no "Here"/"Away" left; `StatusLegend` (now with an optional "Not marked") sits under learner This week, roll call and the admin attendance month grid. Sign out stays on the forced set-password screen, which has no avatar menu.
- `seed.py` posts the coming week's sessions.
- Click-through on a fresh seeded DB passed (3 roles, sidebar, sign-out → own home, MasterClass visible to learner and read-only to trainer, roll call submit, leave Undo, admin and trainer Reports). Screenshots: `docs/screenshots/` at 390×844 and 1440×900.
