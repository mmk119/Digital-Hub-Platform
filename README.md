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
| Admin              | Staff accounts, cohorts, the attendance register and absence requests                 |
| Trainer            | Takes daily attendance for their own cohorts. The lead trainer also runs AI matching  |
| Employment officer | Companies, hiring requests, the lists sent to companies, and placements               |
| Trainee            | Their own home page, attendance, absence requests, profile and CV                     |

The server checks every rule. The frontend only hides what you can't use.

## Where we are

| Feature                                                        | Status      |
| -------------------------------------------------------------- | ----------- |
| Sign in with httpOnly cookies, roles and access checks         | Ready       |
| Staff accounts (create, edit, turn off)                        | Ready       |
| Trainee profiles, and the trainee's own profile with CV upload | Ready       |
| Take daily attendance                                          | Ready       |
| Cohorts, companies and hiring requests                         | In progress |
| AI matching, sending the list, placements                      | Coming next |
| Attendance register, absence requests, Excel export            | Coming next |

## Built with

- **Backend:** Node.js, Express 5, TypeScript, PostgreSQL 17 with raw SQL (`pg`), Zod for validation, JWT in httpOnly cookies, bcrypt, Swagger docs
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS 4, React Router
- **Tests:** Node's test runner with a real database for the API, Vitest and Testing Library with fake API answers (MSW) for the pages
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
| Turned off account | `iyad.mansi@digitalhub.test`       |

To try another role, sign out and sign in as someone else.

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
│       ├── components/   shared pieces: Table, SidePanel, ConfirmDialog, StatusPill...
│       ├── api/          one client for every call, with the cookie refresh built in
│       └── mocks/        fake API answers for tests and dev:mocks
└── docs/erd/             the database diagram
```

Every backend feature follows the same five files. The **schema** checks what comes in, the **repository** holds the SQL, the **service** holds the rules, the **controller** reads the request and sends the answer, and the **routes** list the addresses and who can call them.

The database diagram is in [`docs/erd`](docs/erd/).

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
