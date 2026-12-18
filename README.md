# SMIT Student Management System

A web app for an educational institute to manage **students**, **daily attendance**,
**monthly fees** and **receipts**, with a **dashboard** and **backup/restore**.

It is plain HTML, CSS and JavaScript with no frameworks, build step or server. All data is
stored in the browser (`localStorage`) on the device where it is entered, and the app keeps
working offline after the first visit.

## Run it

Browsers do not run JavaScript modules from a double-clicked `index.html`, so serve the folder
with any static web server and open the address it prints.

Windows, no installs needed:

```powershell
powershell -ExecutionPolicy Bypass -File dev/serve.ps1
```

Then open http://localhost:8080. Other options: `python -m http.server 8080`, `npx serve .`, or
the VS Code Live Server extension.

## First steps

1. **Courses**: add a course with its monthly fee.
2. **Students**: add students; each gets a roll number such as `SMIT-0001`.
3. **Attendance**: pick a course and date, mark Present / Absent / Leave, save.
4. **Fees**: record payments against months; print the receipt.
5. **Settings**: download a backup regularly.

## ⚠️ Your data lives on this device only

- Data is stored in this browser on this computer or phone. It does **not** sync between devices.
- Clearing browser data, using private/incognito mode, or losing the device **deletes it**.
- Use **Settings → Download backup** regularly and keep the file somewhere safe. Restore it
  with **Settings → Restore from a backup**, on this or another device.
- There is no login. Anyone who can use this browser can see the data, so lock the device.
- Browsers allow roughly 5 million characters of storage; Settings shows how much is used and
  every page warns above 80%. That is enough for about 300 active students over 3 years.

## Browser support

Latest two versions of Chrome, Edge, Firefox and Safari, on desktop and mobile.

## Folder layout

```text
*.html            One page per section (dashboard, students, student, attendance, fees,
                  receipt, courses, settings)
sw.js             Service worker for offline use
css/              base (tokens, reset), layout, components, print
js/core/          storage (the only localStorage access), dates, money, validation, errors
js/domain/        courses, students, attendance, fees, backup, activity
js/ui/            DOM helpers, dialogs, forms, tables, toasts, navigation
js/pages/         one script per page
assets/           icons
dev/              developer tools: serve.ps1, selftest.html, seed.html (not part of the app)
specs/            specification, plan, data model, contracts and tasks
```

## Developer tools

- `dev/selftest.html`: checks fee, attendance, date, backup and storage logic against an
  in-memory store (your real data is untouched). Every line should say PASS.
- `dev/seed.html`: replaces all data with sample data (small set, or 1,000 students for a
  performance check). Back up first.

Design documents are in [specs/001-student-management-system](specs/001-student-management-system/).
