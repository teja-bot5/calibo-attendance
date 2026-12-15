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
