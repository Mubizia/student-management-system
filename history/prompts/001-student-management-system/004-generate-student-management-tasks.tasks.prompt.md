---
id: 004
title: Generate student management tasks
stage: tasks
date: 2026-12-18
surface: agent
model: claude-opus-5-5
feature: 001-student-management-system
branch: 001-student-management-system
user: CC
command: /sp.tasks
labels: ["tasks", "students", "attendance", "fees", "dashboard", "backup"]
links:
  spec: specs/001-student-management-system/spec.md
  ticket: null
  adr: null
  pr: null
files:
 - specs/001-student-management-system/tasks.md
 - history/prompts/001-student-management-system/004-generate-student-management-tasks.tasks.prompt.md
tests:
 - none
---

## Prompt

/sp.tasks (no arguments)

## Response snapshot

Generated tasks.md with 61 tasks in 8 phases: Setup (T001–T006), Foundational incl. core modules,
shared UI, page shells, service worker and courses (T007–T024), US1 students MVP (T025–T031),
US2 attendance (T032–T037), US3 fees and receipts (T038–T044), US4 dashboard (T045–T047),
US5 backup/restore and recovery (T048–T051), Polish (T052–T061: self-test, seed data, performance,
edge cases, accessibility, responsive, offline, Lighthouse, README, release check). No automated
test tasks (not requested); each story ends with a manual validation task. 20 tasks marked [P].
Format check passed for all 61 tasks.

## Outcome

- ✅ Impact: Executable task list ready for /sp.implement
- 🧪 Tests: none generated (spec did not request); manual validation tasks per story
- 📁 Files: specs/001-student-management-system/tasks.md
- 🔁 Next prompts: /sp.analyze for a cross-artifact check, or /sp.implement starting with the MVP
- 🧠 Reflection: Courses placed in Foundational because students require a course.

## Evaluation notes (flywheel)

- Failure modes observed: Initially T052 referenced a storage test hook no task created; added useBackend() to T013.
- Graders run and results (PASS/FAIL): Task format check PASS (61/61); ID sequence PASS
- Prompt variant (if applicable): none
- Next experiment (smallest change to try): none
