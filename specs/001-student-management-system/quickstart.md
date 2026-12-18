# Quickstart: Student Management System

## Run locally

The app is static files. ES modules and the service worker do not work from `file://`, so serve
the repository root with any static server, then open the printed address.

```powershell
powershell -ExecutionPolicy Bypass -File dev/serve.ps1
```

(no Python or Node needed), or

```powershell
python -m http.server 8080
```

or

```powershell
npx serve .
```

(or VS Code's Live Server extension). Open http://localhost:8080.

## First-use walkthrough (smoke test)

1. **Courses**: open Courses → add "Web & Mobile App Development", timing "Mon/Wed/Fri 6–8 pm",
   monthly fee 2000.
2. **Students** (US1): add a student in that course with admission date at the start of last
   month. Check the roll number `SMIT-0001` appears. Search by part of the name.
3. **Attendance** (US2): open Attendance, pick the course and today, mark the student Absent, save.
   Check the summary shows 0 present, 1 absent. Reopen the date and change to Present.
4. **Fees** (US3): open Fees → Record payment for the student, amount 2000. Allocation pre-fills
   last month. Save and open the receipt; print preview hides navigation. The ledger shows last
   month Paid and this month Unpaid (Rs 2,000 outstanding).
5. **Dashboard** (US4): shows 1 active student, today's attendance 100%, Rs 2,000 collected this
   month, Rs 2,000 outstanding, and recent actions.
6. **Backup** (US5): Settings → Export. In DevTools → Application → Local Storage, clear the
   `smit:` keys, reload (welcome state), then Settings → Import the file. Everything is back.
7. **Persistence**: close and reopen the browser; all data remains. Turn the network off in
   DevTools and reload; the app still loads.

## Developer self-test

Open http://localhost:8080/dev/selftest.html and check the browser console: every assertion for
fee status, allocations, attendance rate and date helpers prints PASS.

## Quality gates before a story is done

- [ ] Story's acceptance scenarios in spec.md pass by hand.
- [ ] Data survives reload.
- [ ] Usable with keyboard only (Tab, Shift+Tab, Enter, Space, Esc).
- [ ] No horizontal scrolling at 360px, 768px and 1280px (DevTools device toolbar).
- [ ] Browser console shows no errors.
- [ ] Lighthouse (mobile) ≥ 90 for Performance, Accessibility, Best Practices and SEO.

## Resetting data

Export a backup first, then clear the `smit:` keys in DevTools → Application → Local Storage.
