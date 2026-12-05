# Build prompts for Claude Code (paste one at a time, in order)

Before prompt 1: unzip the latest AI Studio export into `reference/ai-studio/` (read-only reference), run `bash scripts/setup-skills.sh`, open Claude Code in the repo root.
After every prompt: look at the screenshots it shows you. If something looks off, reply with the exact thing ("names are too light", "two yellow buttons") — never "make it better".

---

## 1 · Backend complete (FastAPI + PostgreSQL)
```
Read CLAUDE.md and PRODUCT.md. Compare backend/app with the features in reference/ai-studio/server (Express). List every endpoint/feature the AI Studio build has that our FastAPI backend lacks (batches CRUD, learners CRUD + CSV import, trainers, transfers, holidays + per-batch working days with effective dates + extra class days, leave apply/approve/reject/cancel/revoke with LEAVE_APPROVERS, edit requests, settings, reports monthly/daily/individual/batch-wise with Excel+CSV export, notifications, password reset by email link + admin reset, 11:00 IST unmarked check endpoint). Then implement them in routers/services following the existing pattern. Use PostgreSQL via DATABASE_URL (SQLite only in tests). Add pytest tests for: the % formula (BRD 90% example), half-day leave, unmarked days excluded, approved-leave lock, edit window, RBAC scope (trainer other batch → 404, learner other learner → 404). Export a Postman collection to docs/postman/. Stop when `pytest -q` is green and list what you added.
```

## 2 · Frontend foundation (React JS + MUI theme)
```
Read DESIGN.md. Replace Tailwind in frontend/ with MUI v7 (@mui/material, @emotion/react, @emotion/styled) and self-hosted Google Sans Flex. Create src/theme.js exactly from DESIGN.md "Tokens" and "MUI theme mapping" (component overrides included: no elevation, no uppercase, ripple off + press scale, segmented tabs, tinted status chip, table head style). Build the app shell: phone = top bar + 4-tab bottom nav per role; desktop ≥1024px = 232px sidebar on the page ground (active item = neutral grey pill), content max 1200px filling the width. Add the PenTick SVG component (signature) and StatusChip, KpiStrip (one divided container, max 4 figures), EmptyState, PageHeader (28/600 title + one live subline). No screens yet beyond a placeholder per route. Render the shell at 390x844 and 1440x900 and show me both.
```

## 3 · Direction lock (Emil /prototype)
```
/prototype Roll call (trainer, phone 390px) in three genuinely different versions behind a picker: A "Ledger" (rows with P·L·A circles, everyone starts present), B "Seating plan" (2-column seat tiles, tap cycles status, "Front of the room" bar), C "Exceptions only" (big headline "Everyone's here", tap a name chip once for late, twice for absent). Real data: DIET Path-2 B1, 8 learners, Kavya on approved leave. Follow DESIGN.md tokens. Show screenshots of all three.
```
(Pick one, then:) `Promote version <A/B/C> into the real Roll call screen, wired to the API (submit, edit window, locked leave rows, keyboard P/L/A).`

## 4 · Screens, one per prompt
Use this template, changing only the screen line:
```
Build <SCREEN> per PRODUCT.md and DESIGN.md, wired to the real API. Its one question: <QUESTION>. Its biggest element answers that question. Include loading (skeleton), empty and error states. Then: screenshot at 390x844 and 1440x900, run /impeccable critique on it and the unslop signs pass, fix every finding, screenshot again and show me before/after.
```
Order and questions:
1. Learner Home — "Am I marked today, and how is my attendance?" (attendance card moment from DESIGN.md)
2. Learner Calendar + Leaves (apply = leave slip form, defaults to next class day)
3. Trainer Today — "Which batch do I mark now?"
4. Leaves queue (trainer + admin) — "Which leave do I decide next?" (slip, approve/reject inline, remark only on reject)
5. Admin Today — "What needs me today?" (needs-you block, 4-figure strip, today by batch with stacked bars, month chart moment)
6. Admin Attendance (by day = same register; by month = mark grid, no letter codes; audit log)
7. Batches, Learners (CSV import), Trainers — tables, destructive actions in a row menu with hold-to-confirm
8. Reports (default to an active batch) + Holidays & class days + Rules + Requests
9. Login, forgot/reset password, change password

## 5 · Hardening
```
Run Emil /break-ui on Roll call, Learner Home and Admin Today (long names, 40 learners, empty batch, zero data). Fix what breaks. Then /review-animations on the whole frontend and remove anything that fails. Then the Vercel web-design-guidelines review on frontend/src and /impeccable audit; fix all findings. Show the final 390/1440 screenshots of every main screen.
```

## 6 · Ship
```
Add PWA (vite-plugin-pwa: manifest with Calibo icon, installable, no offline caching of API). Deploy: backend on Render (uvicorn, DATABASE_URL to Neon Postgres, JWT_SECRET, LEAVE_APPROVERS, CRON_SECRET), frontend on Vercel (VITE_API_URL). Add a cron-job.org ping for the 11:00 IST unmarked check. Write README deploy steps. Verify login for all three roles on the deployed URL.
```

## 7 · Demo data + viva
```
Generate seed data from my description: <paste how batches, trainers, learners, holidays run>. Every total must add up; no learner marked on a non-working day. Then write docs/VIVA.md: architecture diagram, data model, the % formula with the BRD example, RBAC rules, why each tech choice, and 20 likely viva questions with short answers.
```
