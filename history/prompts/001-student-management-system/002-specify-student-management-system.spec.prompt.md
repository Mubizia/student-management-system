---
id: 002
title: Specify student management system
stage: spec
date: 2026-12-18
surface: agent
model: claude-opus-5-5
feature: 001-student-management-system
branch: 001-student-management-system
user: CC
command: /sp.specify
labels: ["spec", "students", "attendance", "fees", "dashboard"]
links:
  spec: specs/001-student-management-system/spec.md
  ticket: null
  adr: null
  pr: null
files:
 - specs/001-student-management-system/spec.md
 - specs/001-student-management-system/checklists/requirements.md
 - history/prompts/001-student-management-system/002-specify-student-management-system.spec.prompt.md
tests:
 - none
---

## Prompt

/sp.specify (no arguments)

Clarifying answer given by the user during the session:
- Feature scope: "Whole app in one spec" (dashboard, students, attendance and fees as prioritised user stories in a single spec)

Feature description carried from the constitution session: "A Student Management System web application for an educational institute. It will include a dashboard, student records management, attendance tracking, and fee management. Build it using HTML, CSS, JavaScript, and LocalStorage. No backend or database is required."

## Response snapshot

Created branch 001-student-management-system and wrote spec.md with five prioritised user stories
(P1 student records, P2 attendance, P3 fees, P4 dashboard, P5 backup/restore), 30 functional
requirements, 6 key entities, 9 success criteria, edge cases, assumptions (single admin with no
login, one course per student, monthly fee per course, Rs currency, daily attendance) and out of
scope items. Quality checklist passed on the first iteration with no clarification markers.

## Outcome

- ✅ Impact: Full-app specification ready for /sp.clarify or /sp.plan
- 🧪 Tests: none (specification stage)
- 📁 Files: spec.md, checklists/requirements.md
- 🔁 Next prompts: /sp.clarify to confirm assumptions, or /sp.plan
- 🧠 Reflection: Empty command input; scope chosen by the user via a question.

## Evaluation notes (flywheel)

- Failure modes observed: create-new-feature.ps1 printed a spurious parameter-binding error from the shell wrapper but still created the branch and spec file.
- Graders run and results (PASS/FAIL): Spec quality checklist PASS (all 16 items)
- Prompt variant (if applicable): none
- Next experiment (smallest change to try): none
