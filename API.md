# LWX Desk data link: guide for AI agents and automations

One HTTPS endpoint, JSON in and out. Every call carries an access key that maps to one row on the Team tab and that row's role.

```
POST <WEB_APP_URL>            (ends in /exec; follow redirects)
Content-Type: text/plain      (avoids a CORS preflight from browsers)

{"key": "<access key>", "action": "<action>", "params": {...}, "channel": "Agent"}
```

Reply: `{"ok": true, "data": ...}` or `{"ok": false, "error": "<code>", "message": "<what went wrong>"}`.

## Actions

| action | params | returns | lowest role |
| --- | --- | --- | --- |
| whoami | none | your member_id, name, role | Viewer |
| meta | none | every table, its columns and allowed values | Viewer |
| list | table, filter? {column: value or [values]}, search?, limit? | {count, rows} | Viewer |
| get | table, id | one row | Viewer |
| create | table, record {column: value} (no ID: it is assigned) | the new row | Contributor (own items) |
| update | table, id, changes {column: value} | the updated row | Contributor (own items) |
| archive | table, id | the row, now Ended/Archived/Cancelled | Admin |
| meetings | month? (YYYY-MM) | that month's meetings in full weeks, cut to the caller's role | Telecaller |
| close_meeting | meeting_id, record? (client fields), outcome? | the new client; the meeting becomes Closed | Salesperson (own meetings) |
| summary | none | overdue, due this week, reminders (+ renewals, unpaid for money roles) | Viewer |
| finance_summary | month? (YYYY-MM) | fees, cost, margin by client and by service | Owner or key with money access |
| finance_trend | months? (1-12) | fees, cost, margin per month | same |
| log | limit? | latest change log rows | Admin |

Tables: Clients, Projects, Deliverables, Team, Reminders, Change log (Operations sheet); Contracts, Invoices, Cost rates, Expenses (Finance sheet). Columns and allowed values are on each sheet's README tab and in `meta`.

## Rules the link enforces

- Dates are `YYYY-MM-DD`, months `YYYY-MM`, money is whole rupees.
- Status and service values must be from the allowed lists (case does not matter).
- Links between tables use IDs (`client_id: "CL-003"`), and the ID must exist.
- Contributors can only create and change Deliverables and Reminders assigned to themselves.
- Nothing is ever deleted; `archive` hides it.
- Every write is recorded on the Change log tab with your member_id and channel.

## Example

```bash
curl -L -H 'Content-Type: text/plain' -d '{"key":"KEY","action":"update","params":{"table":"Deliverables","id":"DL-0042","changes":{"status":"Done"}},"channel":"Agent"}' "$WEB_APP_URL"
```

The same contract will be served by the Mac app later, so an agent only needs its address changed.
