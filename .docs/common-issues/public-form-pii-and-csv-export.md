# Public Lead Forms: Keep PII Out of Git, Secrets Out of Source, Neutralize CSV Cells

## Context
The Free Session form (`/free-session`) was ported from a standalone PHP app that shipped with its `data/submissions.json`, a hardcoded admin password and a Google Sheets webhook secret. This repository is public.

## Problem
- Importing a legacy form's data folder into git publishes names, phone numbers and mental-health complaints.
- Hardcoded passwords and webhook secrets in source stay in git history forever.
- A CSV export that writes user text verbatim lets a submitted `=HYPERLINK(...)` run as a formula in Excel.
- `apps/web/tests/setup.ts` mocks `src/lib/api` for the whole web suite, so new pages that import it get the mock, not a real client.

## Solution
1. Never copy submission data, `.env` values or secrets from a legacy app. Import existing leads out of band, directly into the database.
2. Store submissions in Postgres (append-only); dedupe only in the admin report, never in storage.
3. Prefix any exported cell starting with `=`, `+`, `-`, `@`, tab or CR with `'` across CSV, Google Sheets, and `.xlsx` exports (including multi-step free-text inputs like goals or fee reasons; see `neutralizeFormula` in `packages/shared/src/free-session.ts` and `writeXlsx` `inlineStr` `numFmtId="49"` in `apps/api/src/services/xlsx.ts`).
4. Keep visitor confirmation e-mails behind a clinical privacy wall: acknowledge receipt and next steps without echoing sensitive free-text clinical complaints, goals, or financial hardship reasons back over unencrypted visitor e-mail.
5. When adding nullable columns to a header-aware Google Sheet sync (`free-session-sheet.ts`), extend Row 1 non-destructively by `PUT`-ing only missing canonical headers to the right end of existing headers (using base-26 multi-letter A1 column conversion `A..Z, AA..AZ`) when fresh records carry new schema fields, never overwriting existing header positions or historical rows.
6. Rate-limit by the last `X-Forwarded-For` entry (the one the ingress appends), not the first (client-controlled).
7. Use a plain `fetch` service for new public pages (as `features/free-session/service.ts`) so tests can stub `fetch` directly.
