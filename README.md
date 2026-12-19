# Campus Placement Tracker

A MERN capstone for campus placement drives. Students start with Academic profile, ex
plore eligible drives, and track applications. Saved drives stay in the current browser, and My applications shows the current stage and latest update. Coordinators manage drives and update applicant stages. All accounts, drives, and applications are stored in MongoDB.

[Download the source ZIP](campus-placement-tracker-source.zip) and extract it before running the setup commands.

## Run locally on Windows

You need Node.js 22.12 or newer, npm, and a reachable MongoDB server. Use MongoDB Community locally or a MongoDB Atlas connection string. The application expects a local MongoDB server at `127.0.0.1:27017` in the example.

Open PowerShell in this folder and run:

```powershell
npm.cmd install
Copy-Item .env.example .env
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
notepad .env
```

In `.env`, paste the generated value into `JWT_SECRET`, check `MONGO_URI`, and fill in `COORDINATOR_PASSWORD` and `DEMO_STUDENT_PASSWORD` with distinct passwords of at least 12 characters. The example emails are used as login identifiers and do not receive email. Save the file without adding it to Git.

```powershell
npm.cmd run seed
npm.cmd run dev
```

Open **http://localhost:5173**. Sign in with the coordinator or demo student email and password from your `.env`. Students can also select **Create an account**. Use two browser tabs to switch between portal roles. Seed only the coordinator with `npm.cmd run seed -- --coordinator-only` if you want to enter every drive yourself. Seeding preserves existing accounts and passwords.

For a local built version:

```powershell
npm.cmd run build
npm.cmd start
```

Open **http://127.0.0.1:4000**. The development version uses Vite's API proxy. The built version serves the React app and API from Express at the same origin. The server binds to loopback for local use.

## Demo in four steps

1. Sign in as coordinator. Create a drive, enter an upcoming deadline and eligibility rules, then publish the draft.
2. Sign in as a student. Save an academic profile, find the drive, and apply. Try a low CGPA first to show an eligibility check.
3. Return as coordinator and open **View applicants**. Advance the applicant through **Shortlisted**, **Interview**, and **Selected**, adding a note.
4. Open **My applications** as the student and show the new stage. Restart the app and reopen it to demonstrate that the record remains in MongoDB.

## Architecture and security

| Layer | Responsibility |
| --- | --- |
| React + Vite | Forms, role-specific portals, filters, feedback, and application tracking |
| Express + Node.js | REST endpoints, authentication, role checks, input validation, and workflow rules |
| MongoDB + Mongoose | Users, academic profiles, drives, and applications |

The client sends JSON requests to Express and a JWT bearer token for authenticated actions. Passwords are salted and hashed with Node's scrypt implementation. Student signup always creates a student account. Login and signup requests are rate-limited. JWTs expire after eight hours and are kept in tab-scoped session storage. Students see their own applications, while coordinators can review the full applicant list.

Academic profile data is self-reported for this capstone. Each application preserves the profile used at submission. A drive is editable while in draft. Once published, its criteria stay fixed and it can be closed. The API checks department, graduation year, CGPA, backlogs, and deadline when applying. Applications are embedded in each drive, capped at 500 per drive for this design. MongoDB's conditional single-document updates prevent duplicate submissions and conflicting stage updates. Expired drives remain visible in history.

## API overview

| Method and path | Access |
| --- | --- |
| GET /api/health | Public |
| POST /api/auth/signup, POST /api/auth/login | Public |
| GET /api/auth/me | Signed-in user |
| PUT /api/student/profile | Student |
| GET /api/student/drives, GET /api/student/applications | Student |
| POST /api/student/drives/:id/applications | Student |
| GET /api/coordinator/drives, POST /api/coordinator/drives | Coordinator |
| PUT /api/coordinator/drives/:id, DELETE /api/coordinator/drives/:id | Coordinator, draft only |
| PATCH /api/coordinator/drives/:id/status | Coordinator |
| GET /api/coordinator/drives/:id/applications | Coordinator |
| PATCH /api/coordinator/drives/:id/applications/:applicationId | Coordinator |

## Verification

`npm.cmd test` runs the built-in Node test suite for eligibility, deadlines, validation, and stage transitions. It works without MongoDB or npm dependencies.

`npm.cmd run test:integration` exercises the JSON API against a real MongoDB server. It creates and removes a uniquely named test database on that server using the connection in `.env`. Use a local or dedicated test MongoDB deployment with permissions for a new temporary database. The test checks draft visibility, role permissions, eligibility, duplicate protection, student privacy, and stage updates.

For the project report, capture the drive dashboard, the student application screen, the coordinator status update, and the updated record from MongoDB Compass. Use actual screenshots and test results from your run.
