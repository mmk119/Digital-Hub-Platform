# Digital-Hub Platform API — Postman (SCRUM-41)

A single Postman v2.1 collection for the Digital-Hub Platform release API, based on `dev` commit `5387eae`. It consolidates examples from the existing SCRUM-36, SCRUM-38, SCRUM-95, SCRUM-102 and SCRUM-103 collections and covers the remaining routes from their Express controllers, schemas and Swagger documentation.

The collection has 16 folders and 87 saved requests, representing 69 distinct HTTP method/path pairs (67 module routes, health and the raw OpenAPI document). Repeated requests illustrate role-specific sign-in, both JD input methods, matching transitions, company answers and selected negative cases. The Swagger UI at `/api/docs` is a browser page, not an additional REST operation.

## Setup

1. From the repository root, install dependencies if needed, configure the backend environment, and run `npm run db:up`. Use the project's normal database setup on a disposable local database. **`npm run db:reset` erases the existing local database; do not run it on data you want to keep.**
2. Run `npm run dev`. Confirm `http://localhost:3000/api/health` is healthy.
3. Import `Digital-Hub-Platform.postman_collection.json` and `Digital-Hub-Platform-Local.postman_environment.json` in Postman. Select **Digital-Hub Platform Local**. The default `baseUrl` already includes `/api`.
4. Open **Auth** and send the sign-in request for the role required by the request description. All listed seed accounts use the project's public demo password, `Password123!`. Postman should retain the HTTP-only access and refresh cookies. Do not disable the cookie jar or add a bearer token or development user header. Use the same hostname throughout. If the local API uses secure cookies, use its supported local cookie configuration; never disable production protections. Refresh or sign in again on session expiry.
5. Send requests **individually**. The collection is a manual API catalog, not an ordered collection-runner scenario. Roles, required IDs, and state transitions vary; running every item consecutively will not produce a clean test run.

## Role guide

| Role | Seed email | Examples |
| --- | --- | --- |
| Director | `joseph.atallah@digitalhub.test` | Staff, cohorts, overview, companies, matching, placements, exports |
| Admin | `razan.aata@digitalhub.test` | Staff, cohorts, trainees, absences, register, overview, company read access |
| Lead trainer | `rim.almahmoud@digitalhub.test` | Assigned cohorts, attendance, absence decisions, matching, register export |
| Trainer | `mohammad.dawi@digitalhub.test` | Assigned cohorts, attendance and permitted trainee records; no lead-only matching |
| Employment Officer | `mona.yehia@digitalhub.test` | Companies, hiring requests, sent trainees, answers, placement outcomes and exports |
| Trainee | `jeneen.aboulaila@digitalhub.test` or `bilal.odeh@digitalhub.test` | Home, own attendance, own absence requests, own profile and CV |

The route descriptions explain the precise access rules. All access is enforced by the server, not Postman.

SCRUM-99: The Holidays folder lists the holidays for any signed-in user. Adding and removing one is for the Director or the Admin, and needs `allowWrites=true` and a `holidayDate` with no attendance taken yet (a far future date is safest). Send Add a holiday, then the 409 example, then Remove a holiday to clean up. Attendance can't be saved on a holiday, so during a real holiday (ex: December 25) the attendance write requests answer 400.

SCRUM-101: The Stipend folder reads earned amounts only. Sign in as a trainee for `/me/stipend`, or as Director, Admin or an assigned Trainer for `/trainees/:id/stipend`. The Employment Officer example expects 403. Omit the month to use the current Beirut month or override `month` in the environment for a historical month. No payments or database writes are performed.

## Variables and writes

- Read variables (`cohortId`, `traineeId`, `companyId`, etc.) have illustrative seed IDs where appropriate. Check current data before using them.
- Date variables are empty by default. A collection-level pre-request script calculates them on every send using `Asia/Beirut`: current month and attendance date, tomorrow for absence start/end, today for cohort and placement start, cohort end 120 days later, joined date equal to cohort start, deadline 30 days later, and placement end 60 days after placement start. Dates are calculated as calendar days and are not saved back to the environment. Enter an explicit date (`YYYY-MM-DD`) or month (`YYYY-MM`) in the environment to override a default. For seed or historical records, choose dates inside the actual cohort/enrollment/placement period; dynamic dates do not alter the database or guarantee matching records exist.
- Mutating business requests have a pre-request guard: `allowWrites` must be `true`, `baseUrl` must point to the default local API, and required target variables must be filled. This uses `pm.execution.skipRequest()` in a compatible Postman version. The guard is an extra safeguard, **not** a replacement for manual review or server authorization. Leave `allowWrites=false` when browsing read requests. Do not run these examples against production.
- Create disposable records first and copy their returned IDs into the appropriate `write...Id` or workflow variables. Never substitute real or shared records just to satisfy a test.
- The attendance write body uses `attendanceRecords`, a JSON array of the complete eligible roster, e.g. `[{"traineeId":123,"status":"Present","arrivalTime":null},{"traineeId":124,"status":"Late","arrivalTime":"09:15"}]`. These are illustrative IDs. Read the actual cohort roster, remove additional display fields, and include every required trainee exactly once.
- `confirmedTraineeIds` must be a JSON array containing exactly the current Suggested trainee IDs. Do not use match IDs. Update `editMatchId` and `answerMatchId` from the relevant list responses.
- PDF uploads require choosing a fake local PDF in the file field (`cv` or `jd`). Maximum file size is 5 MB. For hiring requests choose a PDF **or** pasted text, never both. Seed CV/JD text does not guarantee a physical PDF exists, so downloads may return 404 until a fake PDF is uploaded.
- Successful requests have status checks and JSON/PDF/XLSX content-type checks as appropriate. A few explicit negative requests assert 403 or 409. A valid request can still fail if its target is in the wrong state, its role is wrong, or the demo data has changed.
- Do not export real passwords, cookies, AI keys, private PDFs or trainee records. The environment includes only public demo credentials and empty fields for other credentials and write targets.

## Recommended manual smoke test

1. Health: check 200 and database connected. Auth: sign in as Director and call Who am I.
2. As Director, read staff, tracks, cohorts, trainees, overview and search. Export a register.
3. Sign in as lead trainer and read assigned cohorts, a roster and request 5's matching list. Run AI matching only on an explicitly chosen demo request, with writes enabled; this can use the configured AI service and incur cost.
4. Sign in as Jeneen, read `/me/home`, `/me/attendance`, `/me/profile`, and `/me/absence-requests`. Run the trainee home privacy check, then verify the staff board returns 403. Sign in as Bilal and inspect his actual rate. It depends on the recorded data and the shared rate rule excluding Excused days.
5. Sign in as Employment Officer, read companies, hiring requests, sent matches and placement overview. Download the Excel placement report.
6. Optional end-to-end write flow on disposable data: create company → create hiring request (one JD source) → sign in as lead trainer → run matching / edit → send exact Suggested IDs → sign in as Employment Officer → record answers → update the created placement. The last answer closes the request automatically. A manual close with any unanswered Sent match is refused with 409. Repeating the close on an already Closed request also returns 409; use the "Conflict: close an already Closed request" example with a verified Closed ID. Turn writes off when finished.
7. Sign out. A protected request should return 401 (the normal success assertion in a read request will fail intentionally if you use it for this negative check).

## Repository verification

These JSON exports were checked for parseability, route coverage, declared environment variables and request-script syntax during generation. They are not a substitute for the backend/frontend regression suite. Live requests must be verified against the running local server in Postman. Keep this collection aligned with future API changes. The existing per-ticket collections under `backend/test/` remain unchanged for their focused regression workflows.
