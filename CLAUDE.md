# LWX Desk: notes for Claude Code

Client dashboard for Lighthouseworx Digital (owner: Anurag). Tracks clients, tasks (deliverables), fees collected vs pending vs potential, reports and spend.

## How it fits together

- **Data**: two Google Sheets in Drive folder "Lighthouseworx Dashboard". *LWX Operations* (team-visible): Clients, Projects, Deliverables, Team, Reminders, Change log. *LWX Finance (private)*: Contracts, Invoices, Cost rates, Expenses. Columns are defined once in `backend/schema.json`.
- **Data link (API)**: Google Apps Script web app, source in `backend/src/*.js`, built into one file `backend/Code.gs` by `python3 backend/build_gs.py`. One POST endpoint `{key, action, params}`; see `API.md`. Also hosts the Telegram bot webhook (`?tg=` secret) and the daily 9:00 IST brief and nightly backup triggers.
- **Frontend**: plain HTML/CSS/JS at the repo root (`index.html`, `app.js`, `styles.css`), no build step, served by GitHub Pages. `config.js` holds the web app URL.

## Rules that must hold

- Data stays plain and portable: one tab per table, one row per record, IDs with prefixes (CL-, DL-, CT-, INV- ...), ISO dates, whole rupees. IDs are never reused.
- Logic lives in code, never in spreadsheet formulas, so the backend can move to a Mac-hosted server later with the same API contract.
- Every write goes through the data link and is logged in Change log; money tables are logged as "(private)" because the Operations sheet is team-visible.
- Roles: Owner > Admin > Contributor > Viewer. Contributors edit only their own deliverables/reminders and never see money. Only Owner/Admin can delete, and only Deliverables/Reminders.
- No secrets in this repo (it is public). Keys live in Apps Script Script Properties.

## Status at handover (20 Dec 2026)

- Done: both sheets created; data link deployed by Anurag (URL in `config.js`); app pushed to this repo; 14 backend tests passing.
- Check first: GitHub Pages is on (Settings > Pages > main, root) and the app opens at https://lighthouseworxdigital.github.io/lhwdashboard/; the latest `backend/Code.gs` is deployed as a new version; Script Properties hold `WEBAPP_URL` and `APP_URL`.
- Not done yet: Telegram bot (SETUP.md Part 3: BotFather token, Anthropic key, run `connectTelegram`, send `/link <code>`); real client data, cost rates and team roles (sheets are empty); `clasp` setup so backend changes deploy without copy-paste.
- Never tested against the live Google account from the build environment (its network blocked script.google.com): test live calls first and fix what breaks.

## Working on it

- Tests: `cd backend && python3 build_gs.py && node test/run.js` (mocks Apps Script services and the sheets).
- Visual check: `node backend/test/serve.js` (serves the app on :8765 with seeded data and a mock API), then `python3 backend/test/shots.py clients,tasks,fees,reports,spend` for phone/iPad/desktop screenshots.
- Deploying the backend: paste `backend/Code.gs` into the Apps Script project "LWX Data Link", or use `clasp push`, then Deploy > Manage deployments > edit > New version (keeps the same /exec URL).
- Deploying the frontend: push to `main`; GitHub Pages serves it. Bump the cache name in `sw.js` when shipping app changes.
- Planned next phase: move the backend to a Mac-hosted server (SQLite) behind a Cloudflare Tunnel, keeping the same actions so the frontend and agents only change their URL.
