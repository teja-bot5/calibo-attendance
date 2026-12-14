# Design v5 rebuild — progress

Rebuilding the frontend to the handoff in `design/` (DESIGN.md, png/, screens/). Logic, API calls,
route guards and business rules stay as they were; only look and layout change.

Work is split across two chats: this one did steps 1–4 and 6; the admin screens (step 5) run in a
separate chat. Shared components live in `frontend/src/ui/` and are kept stable; ask before changing them.

## Done
1. **Foundation** (cda871f): theme.js (only place for colours), fonts (Plus Jakarta Sans, Host Grotesk),
   AppFrame with desk frame ≥1024 / hybrid 72px rail 600–1023 / phone tab bar <600, PhaseMark, PastelCard,
   HeroCard (area + bar chart), DataTable (cards on phone, `hide: "hybrid"` columns), DarkActionCard (no tilt),
   Segmented P/L/A, SegTabs, SubmitBar, Banner, LockedTag, Sheet (phone sheet / modal / desk side sheet),
   Toast, loading / empty / error states, ProfileCard. Kit page and /dev/kit removed.
2. **Sign-in family** (cee1784): login, forgot (email + ask admin), check mail, set password, in-app change password.
3. **Learner** (346004d): overview, calendar, leave, apply (sheet / modal / side sheet, Full / First half /
   Second half → `half`), profile, states. Backend: `leave_applications.half` + migration + tests; learner
   dashboard returns class start time, trainers and the approvers setting.
4. **Trainer**
   - 66c9c4a overview, roll call (marking, submitted + countdown, conflict sheet, window closed, ask admin),
     approvals + note (shared LeaveRequest sheet). Backend: trainer dashboard `month_all`; roster rows
     `saved_at` / `saved_by_name` (+ test).
   - 385f1af history. Backend: history days `saved_at`, `saved_by_name`, `edit_days_left` (+ test).
   - dba8fac batches (list + `/trainer/batches/{id}` detail with each learner's %).
   - 5ac2370 requests to admin (learner + right mark go into the note; API unchanged).
   - 2d00ec9 notifications (shared by all roles); `/trainer/leaves/{id}` opens that request;
     "sent" dates use the IST day.
   - f785e67 reports (shared with admin): Daily / Monthly / Learner / Batch-wise, CSV + Excel.
   - 0a9cf27 profile (new page, `trainer/profile` in screens.js).
6. **PWA** (a55cab4): app icon PNGs (butter square + mark) replace the PenTick SVGs; manifest; install
   sheet on phones (Android: browser install, iOS: Safari steps), shown once.

Width matrix (320, 360, 390, 430, 768, 820, 1024, 1280, 1440, 1920, 2560, 844×390) run on login, learner
overview, roll call, admin today and admin learners: no horizontal scroll or cut-off content. (The checker
flags login's screen-reader-only heading and labels; that is expected.) Roll call at 320 needed a
narrower date pill and count tiles; fixed.

Checks: `pytest -q` 90 passed; `npm run build` clean. Each screen shot at 390×844 and 1440×900 and
compared with design/png. Click-throughs with no console errors: learner apply leave → toast; trainer
roll call → submit → conflict sheet; trainer request → Sent; notification → leave sheet; Excel export.

## Next (other chat / final pass)
5. Admin: today, batches, learners (+CSV, transfer, bulk), trainers (+temp password), holidays, attendance
   (+correction reason, audit log), leaves & requests (LeavesDesk + LeaveRequest are shared and already
   rebuilt), settings; admin phone = light companion; admin profile page (`admin/profile` in screens.js).
   Click-through: admin correction with reason → audit entry.
7. Cleanup once admin is done: delete `src/components/*` and `theme.legacy.js` (admin pages still import
   them), old fonts; root DESIGN.md ← design/DESIGN.md + responsive rules; docs/screenshots (390 / 768 /
   1440) replace the v2 set; re-run the width matrix if admin today / learners change again.

## Differences from the design (and why)
- Batch names are long ("DIET Path-1 Batch-1"), where the design uses short codes ("B07 GenAI"); cards keep
  words whole instead of shortening. Class topics show the batch/course name (we don't store topics).
- Learner hero has no 1W range; class times show the start time only (no end time stored).
- Roll call has no "Time in" column (arrival time isn't stored).
- History "Saved" shows who last saved the roll call and when (new API fields), not a separate marker.
- Requests: the learner and the right mark are written into the note text (the request API stores a note).
- Install sheet on iOS says "Got it", not "Show me": Safari has no API to open the Share sheet.
- Batch detail has no room ("Lab 3"); we don't store one.
- Manifest no longer locks portrait, so the installed app follows the phone (landscape must stay usable).
- Tablets use the hybrid rail instead of the design's tablet tab bar (per the responsive rules).
- 7-column grids can't reach 44px-wide targets at 320–360px.

## Notes
- Page content is a CSS query container (`containerName: "page"`): grids switch on the real content width
  (`@container (min-width: …)`). Anything `position: fixed` inside a page must be portalled (SubmitBar is).
- Screenshot checker lives outside the repo (Playwright). Dev only: `?install=ios|android` shows the install sheet.
