# Bloom Campus: build plan

> **Plan change, 29 Dec 2026:** the whole prototype is built before the pilot school starts. The school begins testing in February 2027, so there is no partial hand-over in January. The phases below are now the build order, not release dates.
>
> **Built so far:** database with school separation, sign-in (staff and student forms), owner portal (create school, plan, status), school pages for terms, classes, class subjects and teachers, subjects, staff with roles and salary. **Not yet run against the live site:** nothing is deployed, and the server secret key is not set.


The HTML prototype is the specification. Every page in it is built here, in an order that lets the first school start using the product after Phase 1 instead of waiting for everything.

Stack: Next.js 16 (App Router), Supabase (Postgres, Auth, Storage), Paystack. Each school's rows carry `school_id`; row-level security keeps schools apart (see `supabase/migrations`, tested by `npm run test:db`).

## Phase 0: foundation (done)

- App skeleton, sign-in, session refresh (`src/proxy.ts`), first signed-in page.
- Database: schools, memberships and roles, terms, staff and pay, classrooms, subjects, students, parents, scores and score locks, report cards, bills, payments, allocations, receipts.
- 25 access checks: one school cannot read another, teachers cannot see pay, students see only their own record, submitted scores are locked, only finance records payments.

## Phase 1: a school can run a term

1. Owner portal: create, activate and suspend schools; step into a school.
2. School set-up: profile, terms, classrooms, subjects, staff with roles and sections.
3. Students and parents, including the Excel import (Onboarding/Migration).
4. Student sign-in.
5. Scores, score submission and locking, grading schemes.
6. Report cards: comments, attendance, skills and behaviour, release and withdraw, print and download.
7. Fees by hand: bills (day and boarder amounts), cash payments, receipts, fees status, fees clearance, invoices.
8. Section scoping in the database rules: principal and vice principals to secondary, head teacher to nursery and primary, teachers to their own classes.

## Phase 2: online money and the public face

- Paystack payments with webhook confirmation, bank-transfer claims and review, payment log, fee rules.
- Public school website with map and online admissions; admission letters.
- Timetable with period times and breaks; homework; notices and notifications; promotion; subject registration.

## Phase 3: teaching tools

- CBT tests, lesson notes with images, newsletters, QR logbook, letters and documents, ID cards, broadsheets, Excel export.

## Phase 4: operations and the platform business

- Expenses and payroll with verification; boarding (hostels, rooms, roll call, exeat, sick bay, damage reports); receipt design.
- Plans and locks, school billing to Bloom Campus, owner website content and themes, login monitoring.

## Decisions still open

| Decision | Why it matters |
| --- | --- |
| How students sign in | Name plus admission number is guessable by classmates. A password or PIN set by the school is safer. |
| Paystack set-up | Either one Bloom Campus account with a sub-account per school, or each school's own keys. This changes who holds the money and how settlement works. |
| Hosting and domain | Needed before the pilot school can sign in. |
| SMS and email provider | Notices, receipts and password resets need one. |
| Data protection | The product holds children's records. Check what the Nigeria Data Protection Act requires before the pilot goes live. |
