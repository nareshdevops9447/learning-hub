# Testing Learning Hub: quick guide

## 1. Start it
Requires **Node.js 22.13 or later** (check with `node --version`; download from nodejs.org). No `npm install` is needed to run the app.

```bash
cd learning-hub
npm start
```
Open **http://localhost:3000**. The first start creates `data.db` with demo data. To start fresh at any time, stop the server and run `npm run reset`.

## 2. Demo accounts
| Role | Email | Password |
|---|---|---|
| Admin | admin@lms.local | admin123 |
| Instructor | instructor@lms.local | instructor123 |
| Manager | manager@lms.local | manager123 |
| Learner (Leo) | learner@lms.local | learner123 |
| Learner (Lina, reports to the manager) | lina@lms.local | learner123 |

Tip: use a normal window plus a private/incognito window to be signed in as two people at once.

## 3. Things to try

**As a learner (Leo)**
1. **Dashboard → Workplace Safety Essentials → Start course.**
2. Read the first lesson and click **Mark as complete**. The progress bar moves and the next item unlocks.
3. Watch the video. Try dragging to the end: it does not count. Watching about 90% completes the lesson. Leave the lesson and come back: it resumes where you stopped.
4. Take **Hazard Awareness Check**. Fail it once to see attempts left, then pass it.
5. Finish the course to get a certificate under **Certificates** (printable, and verifiable by code).
6. **Appraisals → 2026 H2**: rate yourself and **Submit to manager**.

**As the manager**
- The dashboard shows your team's progress. Open **Progress reports → Workplace Safety Essentials** for the learner × lesson grid and the **Export CSV** button.
- **Appraisals**: rate Leo, then **Complete review**. Sign in as Leo again to **Acknowledge** it.

**As the admin**
- **Course builder**: create a course, add modules and lessons (upload your own MP4 or paste a link), and add an assessment with questions. Tick **Published**.
- **People**: add users, set their manager.
- **Lockout and reset**:
  1. Sign out and enter a wrong password 5 times for `lina@lms.local`. The account locks for 15 minutes.
  2. As admin, open **People**: Lina shows **Locked**. Click **Unlock**, or click **Create reset link** and open the link in a private window to set a new password.
- **Notifications**:
  1. In **Progress reports**, open a course, expand **Assign learners**, pick Lina, set the due date to **yesterday**, and click **Assign course**.
  2. Sign in as Lina: the bell shows **1** (overdue).
  3. Sign in as the manager: the bell shows Lina's overdue course.

Check it on a phone-sized window and in dark mode too.

## 4. Automated tests (optional)
```bash
npm test                                  # 45 API tests, no install needed
npm install && npx playwright install chromium
npm run e2e                               # 28 browser tests
```

## 5. Notes
- The sample videos stream from a public Google sample bucket, so you need internet for them. Uploaded videos are stored in `uploads/`.
- Run it with Docker instead: `docker compose up` (see README → "Running with Docker").
- Found a problem? Note the steps, what you expected and what happened, and I'll pass it to the team as a backlog bug.
