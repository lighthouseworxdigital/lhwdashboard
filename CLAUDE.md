# LWX Desk: notes for Claude Code

Client dashboard for Lighthouseworx Digital (owner: Anurag). Tracks clients, the services each pays for (billed upfront per period), fees (pending, overdue, past overdue, part payments), tasks, costs, profit and invoices. Branded in the Lighthouseworx palette.

## How it fits together

- **Data**: two Google Sheets in Drive folder "Lighthouseworx Dashboard". *LWX Operations* (team-visible): Clients, Tasks, Reminders, Meetings, Team, Change log. *LWX Finance (private)*: Services, Billing periods, Payments, Costs, Cost rates, Change requests. v1 tabs (Projects, Deliverables, Contracts, Invoices, Expenses) are left in place but unused. Columns are defined once in `backend/schema.json`.
- **Data link (API)**: Google Apps Script web app, source in `backend/src/*.js`, built into one file `backend/Code.gs` by `python3 backend/build_gs.py`. One POST endpoint `{key, action, params}`; see `API.md`. Also hosts the Telegram bot webhook (`?tg=` secret) and the daily 9:00 IST brief and nightly backup triggers.
- **Frontend**: plain HTML/CSS/JS at the repo root (`index.html`, `app.js`, `styles.css`), no build step, served by GitHub Pages. `config.js` holds the web app URL.

## Rules that must hold

- Data stays plain and portable: one tab per table, one row per record, IDs with prefixes (CL-, DL-, CT-, INV- ...), ISO dates, whole rupees. IDs are never reused.
- Logic lives in code, never in spreadsheet formulas, so the backend can move to a Mac-hosted server later with the same API contract.
- Every write goes through the data link and is logged in Change log; money tables are logged as "(private)" because the Operations sheet is team-visible.
- Roles: Admin (everything, only role that deletes), Salesperson (own clients only; every create/edit becomes a Change request an Admin approves; never sees costs or profit), Telecaller (books meetings and sees the whole meeting calendar, nothing else; allowed calls listed in `TELE_ACTIONS`), Service Team (tasks for all clients, marks delivered, never sees money). Old Owner/Contributor/Viewer rows map to Admin/Service Team.
- Billing: each Service generates Billing periods (catching up from its start date, 7 days ahead). Status: Upcoming > Pending (within GRACE_DAYS, default 7) > Overdue > Past overdue (due in an earlier month); Partly paid / Received from Payments. Contract changes live in `32_contracts.js` (actions `edit_period`, `decline_period`, `end_service`, `restart_service`): declining a period sets it to Declined and ends that service with the period before it; money owed for earlier periods stays owed. Anchor client = 10,000+ a month. Invoices: LWX/yyyy/mm/NNN, serial per month, PDF saved to Drive > Invoices, no GST.
- Meetings (`34_meetings.js`): booked, moved and marked without approval; one person cannot hold two overlapping meetings. `close_meeting` adds the client (a salesperson's waits for approval) and links it; if that client is rejected or deleted the meeting goes back to Scheduled. The Meetings tab makes itself on the first booking (`"auto": true` in the schema).
- No secrets in this repo (it is public). Keys live in Apps Script Script Properties.

## Status at handover (20 Dec 2026)

- Done: both sheets created; data link deployed by Anurag (URL in `config.js`); app pushed to this repo; 14 backend tests passing.
- Check first: GitHub Pages is on (Settings > Pages > main, root) and the app opens at https://lighthouseworxdigital.github.io/lhwdashboard/; the latest `backend/Code.gs` is deployed as a new version; Script Properties hold `WEBAPP_URL` and `APP_URL`.
- Not done yet: Telegram bot (SETUP.md Part 3: BotFather token, Anthropic key, run `connectTelegram`, send `/link <code>`); real client data, cost rates and team roles (sheets are empty); `clasp` setup so backend changes deploy without copy-paste.
- Never tested against the live Google account from the build environment (its network blocked script.google.com): test live calls first and fix what breaks.

## Working on it

- Tests: `cd backend && python3 build_gs.py && node test/run.js` (mocks Apps Script services and the sheets).
- Visual check: `node backend/test/serve.js` serves the app on :8765 with seeded v2 data and a mock API; it writes mock Admin, Salesperson, Service Team and Telecaller keys to `backend/test/shots/keys.json` (gitignored). Open `http://localhost:8765/?k=<key>`.
- Deploying the backend: `cd backend && ./deploy.sh "what changed"` builds, runs the tests, pushes `Code.gs` with clasp and moves the existing deployment (ID read from the URL in `config.js`) to a new version, so the /exec URL stays the same. One-time setup: `npm i -g @google/clasp`, turn on the Apps Script API at https://script.google.com/home/usersettings, `clasp login`, then `./deploy.sh --link <scriptId>` (clones into gitignored `backend/gas/`). Fallback: paste `Code.gs` in the editor, then Deploy > Manage deployments > edit > New version.
- Live testing: put an access key in `backend/test/key.txt` (gitignored), never in the repo or chat.
- Deploying the frontend: push to `main`; GitHub Pages serves it. Bump the cache name in `sw.js` when shipping app changes.
- Planned next phase: move the backend to a Mac-hosted server (SQLite) behind a Cloudflare Tunnel, keeping the same actions so the frontend and agents only change their URL.
