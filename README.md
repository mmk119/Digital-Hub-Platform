<p align="center">
  <img src="The%20Digital%20Hub%20logo.png" alt="The Digital Hub" width="220">
</p>

<h1 align="center">Digital-Hub Platform</h1>

<p align="center">
  One place for The Digital Hub to run its training program: cohorts, daily attendance,
  trainee profiles, and getting trainees placed in partner companies.
</p>

---

## Why we built it

The Digital Hub runs four month full stack cohorts with UNRWA. After the training, trainees go on a placement with a partner company. Today that work lives in spreadsheets, chats and email: who came to class, who is ready, which company asked for which developers, who got placed.

Digital-Hub Platform puts it in one app. Trainers take attendance in a minute. Trainees keep their profile and CV up to date. When a company sends a hiring request, the lead trainer gets a ranked shortlist from AI matching, checks it, and sends it. The employment officer follows every placement until the company decides to keep the trainee.

We are three trainees in the Full Stack Development course at The Digital Hub with UNRWA, and this is our team project.

## What each role can do

| Role               | What they do in the app                                                               |
| ------------------ | ------------------------------------------------------------------------------------- |
| Director           | Sees everything: overview, cohorts, staff accounts, attendance, companies, placements |
| Admin              | Staff accounts, cohorts, the attendance register, absence requests and holidays       |
| Trainer            | Takes daily attendance for their own cohorts. The lead trainer also runs AI matching  |
| Employment officer | Companies, hiring requests, the lists sent to companies, and placements               |
| Trainee            | Their own home page, attendance, stipend, absence requests, profile and CV            |

The server checks every rule. The frontend only hides what you can't use.

## What's in this release

Everything below is in this release.

- Sign in with httpOnly cookies, roles and access checks
- Overview for the director and the admin
- Staff accounts: create, edit and turn off
- Cohorts, their staff, and adding trainees to a cohort
- Trainees page with attendance, absence, matching status and company
- Trainee profiles with GitHub, LinkedIn and portfolio links, and the trainee's own CV upload
- Take daily attendance and correct the saved day: Excused only from an approved absence request
- Holidays: no attendance on a holiday, and a holiday never counts in a rate or the stipend
- Attendance register with Excel export
- Absence requests: trainees ask, staff approve or reject
- Trainee home and My attendance, with "Request an absence"
- Monthly stipend from attendance, on the trainee home and the trainee profile
- Companies and hiring requests, with the JD as a PDF or pasted text
- AI matching: run it, remove or add trainees, send the list
- Company answers, the placement board with Excel export, and correcting an outcome
- Search from the top bar

Forms that create or edit a whole record (a staff account, a cohort, a trainee, a company, a hiring request) open on their own page, and ask before you leave with unsaved changes.

## Built with

- **Backend:** Node.js, Express 5, TypeScript, PostgreSQL 17 with raw SQL (`pg`), Zod for validation, JWT in httpOnly cookies, bcrypt, Swagger docs
- **AI matching:** the OpenAI Responses API with a strict JSON schema, checked with Zod. Without a key, the matching rules make the list on their own
- **Files:** Multer for CV and JD uploads, `pdf-parse` to read the JD text, ExcelJS for the Excel exports
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS 4, React Router, React Hook Form with Zod
- **Tests:** Node's test runner with a real database for the API, Vitest and Testing Library with fake API answers (MSW) for the pages, and Postman collections
- **Tools:** Docker for the database, ESLint, Prettier, GitHub, Jira

## Run it on your computer

You need **Node.js 24**, **Docker Desktop** and **Git**.

**1. Get the code and install everything**

```
git clone https://github.com/mmk119/Digital-Hub-Platform.git
cd Digital-Hub-Platform
npm run setup
```

`npm run setup` installs the root, the backend and the frontend in one go.

**2. Make your `.env`**

Copy the example (Windows first, then Mac or Linux):

```
copy backend\.env.example backend\.env
cp backend/.env.example backend/.env
```

Open `backend/.env` and fill in two things:

- `DB_PASSWORD`: any password with letters and numbers only
- `JWT_ACCESS_SECRET`: make your own with
  `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`

`OPENAI_API_KEY` is optional. With your own key, AI matching scores the trainees and writes a reason for each. Without one, the app still runs and matching uses the rules only. Check a key with `npm run ai:check --prefix backend`.

Never commit `.env` and never paste its values anywhere, including in a chat.

**3. Start the database and fill it**

Open Docker Desktop first, then:

```
npm run db:up
npm run db:reset
```

`db:reset` deletes everything and runs every migration and seed again, so you get the same clean data as the rest of the team. Run it again whenever a pull changes the database.

**4. Start the app**

```
npm run dev
```

This starts both apps in one terminal. Lines from the backend start with `[api]` and lines from the frontend with `[web]`. Press Ctrl+C once to stop both.

| What     | Address                        |
| -------- | ------------------------------ |
| The app  | http://localhost:5173          |
| The API  | http://localhost:3000/api      |
| API docs | http://localhost:3000/api/docs |

## Sign in

Every seed account uses the password **`Password123!`**

| Role               | Email                              |
| ------------------ | ---------------------------------- |
| Director           | `joseph.atallah@digitalhub.test`   |
| Admin              | `razan.aata@digitalhub.test`       |
| Lead trainer       | `rim.almahmoud@digitalhub.test`    |
| Trainer            | `mohammad.dawi@digitalhub.test`    |
| Employment officer | `mona.yehia@digitalhub.test`       |
| Trainee            | `jeneen.aboulaila@digitalhub.test` |
| Trainee, low rate  | `bilal.odeh@digitalhub.test`       |
| Turned off account | `iyad.mansi@digitalhub.test`       |

Rim is the lead trainer of Cohort 4, so she runs AI matching. Bilal is under the attendance minimum, so he shows up in red across the app. Iyad's account is turned off, so his sign in is refused.

To try another role, sign out and sign in as someone else.

## Try the main flow

Start from a fresh `npm run db:reset`, then follow one trainee from the first day to a job:

1. **Director (Joseph):** create a cohort, assign its staff, and add a trainee.
2. **Trainee (Jeneen):** upload a CV, add a LinkedIn link, and request an absence for today.
3. **Lead trainer (Rim):** approve the request, then take today's attendance. Jeneen is already Excused and locked, and a late trainee shows how late they are. Open the register.
4. **Employment officer (Mona):** create a hiring request with a JD.
5. **Lead trainer (Rim):** run AI matching, remove one trainee, add another, and send the list.
6. **Employment officer (Mona):** accept one trainee and decline another, then check the placement board and both Excel exports.
7. **Trainee (Jeneen):** see what she earned this month on her home page.

On a public holiday, like December 25, Take attendance shows "Today is a holiday" instead of the sheet. The admin keeps the list on the Holidays page.

## How attendance rates work

Every page uses one rule, written once in `backend/src/db/attendanceRate.ts`:

- Rate = (Present + Late) ÷ the days recorded while the trainee was enrolled, with excused days left out
- A recorded day with no mark counts as absent
- Absence = 100 minus the rate, so the two always add up to 100
- A trainee with only excused days, or no days yet, has no rate
- The minimum (80% unless changed) comes from `min_attendance_rate` in the Settings table, and every page flags a rate under it
- A holiday has no attendance day, so it never counts
- Excused only comes from an approved absence request. A trainer marks Present, Late or Absent

## How the stipend works

The stipend is worked out from attendance when a page asks for it. It's never stored, and the app pays nothing.

- A full day (9:00 to 4:00, onsite or remote) earns $7.50
- A late day earns its share of the 7 hours, from the arrival time to 4:00. Arriving at 11:00 is 5 of 7 hours, so $5.36
- An absent or excused day earns nothing, and a holiday has no day at all
- Each day is rounded to the cent, then the days are added. The total starts again on the 1st of each month
- A trainer sees only the days in their own cohorts, and the card says so when another cohort's days are left out

## Commands

Run these from the root folder.

| Command             | What it does                                            |
| ------------------- | ------------------------------------------------------- |
| `npm run setup`     | Installs the root, the backend and the frontend         |
| `npm run db:up`     | Starts the PostgreSQL container                         |
| `npm run db:reset`  | Rebuilds the database with the migrations and the seed  |
| `npm run dev`       | Starts the backend and the frontend together            |
| `npm run check`     | Every check we run before a PR, for both apps           |
| `npm run check:api` | Backend only: format, types, unit and integration tests |
| `npm run check:web` | Frontend only: lint, types, tests, format and the build |

Each app also has its own commands inside `backend` and `frontend`, like `npm run dev:mocks` in the frontend to work with fake API answers.

## How the code is organized

```
Digital-Hub-Platform/
├── backend/
│   ├── database/
│   │   ├── migrations/   tables, types and rules, numbered in order
│   │   └── seeds/        the demo data everyone shares
│   ├── src/
│   │   ├── modules/      one folder per feature: schema, repository, service, controller, routes
│   │   ├── middleware/   sign in, roles, access to a cohort, errors
│   │   └── docs/         the Swagger description, one file per module
│   └── test/             unit tests (*.test.ts) and tests with the database (*.integration.ts)
├── frontend/
│   └── src/
│       ├── pages/        one folder per feature, the same names as the backend modules
│       ├── components/   shared pieces: Table, FormPage, SidePanel, ConfirmDialog, StatusPill...
│       ├── api/          one client for every call, with the cookie refresh built in
│       └── mocks/        fake API answers for tests and dev:mocks
└── docs/
    ├── erd/              the database diagram
    └── postman/          one Postman collection for every route, with its guide
```

Every backend feature follows the same five files. The **schema** checks what comes in, the **repository** holds the SQL, the **service** holds the rules, the **controller** reads the request and sends the answer, and the **routes** list the addresses and who can call them.

The database diagram is in [`docs/erd`](docs/erd/).

## Links

| What                | Where                                                                                                     |
| ------------------- | --------------------------------------------------------------------------------------------------------- |
| API docs (Swagger)  | http://localhost:3000/api/docs while the backend runs                                                     |
| Postman, all routes | [`docs/postman`](docs/postman/), one collection and a local environment, with a guide                     |
| Postman, by feature | [`backend/test`](backend/test/), one `*.postman_collection.json` per feature, for repeat checks           |
| Database diagram    | [`docs/erd`](docs/erd/) as PDF, PNG and SVG, and as text in [`erd.dbml`](backend/database/erd.dbml)       |
| Design              | [Digital-Hub Platform design](https://claude.ai/artifact/PXwDwnXG8g53hYRvqiH4DH)                          |
| Jira board          | [SCRUM board](https://mohammad-kassem.atlassian.net/jira/software/projects/SCRUM/boards/1) (team members) |

For the full collection, import both files from `docs/postman`, pick the **Digital-Hub Platform Local** environment, sign in from the Auth folder, and send requests one by one. Its [guide](docs/postman/README.md) explains the roles and how to turn on the requests that change data.

The feature collections in `backend/test` sign in by themselves and run start to finish on a fresh `npm run db:reset`, ex: `npx newman run backend/test/SCRUM-38.postman_collection.json --env-var baseUrl=http://localhost:3000/api`.

## Left for later

These five parts are designed but not in this release. Most of their tables are already in the database, so they can be built on top of what's here.

- **Schedule and guest speakers:** the weekly schedule of sessions per track, taught by a staff member or an invited guest speaker
- **Assignments, grades and comments:** assignments and projects, draft and confirmed grades, and trainer comments. Trainees see the comments, never the grades
- **Teams and final review:** project teams and one final review per team
- **Announcements:** the admin posts to everyone, a cohort, a track or staff only
- **Attendance corrections with a reason:** the admin corrects a saved mark with a required reason, saved in the audit log. Today a trainer can already correct their own saved day, and changes already go to the audit log

## How we work together

- `main` is the final version. `dev` is where everything comes together.
- Every Jira story gets its own branch from `dev`, like `feature/scrum-26-staff-accounts`.
- Every pull request goes into `dev` and needs one review from a teammate. We merge with a merge commit and delete the branch after.
- Commit messages are plain sentences that start with the Jira key, like `SCRUM-26 Add staff accounts`.
- We add files by name (`git add backend/src/modules/staff`), never `git add .`, and check `git status` before every commit.
- Only `.env.example` goes in the repo. No `.env`, no `node_modules`, no `dist`, no uploaded files.
- Before opening a PR, `npm run check` must pass.

## When something goes wrong

**`ECONNREFUSED` on port 5432 or 5433, or `db:reset` says it can't reach PostgreSQL**
Docker Desktop is closed or the container stopped. Open Docker Desktop, wait for "Engine running", then `npm run db:up`.

**A page or a test gives 500, and the backend log shows code `42703`**
Your database is older than the code: a pull added a column. Run `npm run db:reset` once.

**`JWT_ACCESS_SECRET must be set in .env`**
Your `backend/.env` is missing the secret, or it's shorter than 32 characters. See step 2.

**Sign in answers "Too many tries"**
After 10 wrong passwords from the same computer, sign in waits 15 minutes. Stop the backend and start it again to reset it while developing.

**`Cannot read properties of undefined (reading 'bind')` when running the frontend tests**
Your Node.js is older than 24. Install Node 24 and open the terminal again.

**The port is already in use**
Another copy of the app is still running. Close the other terminal, or stop it with Ctrl+C.

## The team

| Name                      | Role in the team |
| ------------------------- | ---------------- |
| Mohammad Kassem           | Team leader      |
| Jeneen Mohamad Abou laila | Developer        |
| Abdalaziz Hussam Hweidi   | Developer        |

Built during the Full Stack Development course at The Digital Hub with UNRWA, December 2026.
