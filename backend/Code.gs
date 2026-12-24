/**
 * Lighthouseworx Dashboard - data link (API), Telegram bot and timed jobs.
 * One Apps Script project. Paste this whole file into Code.gs.
 *
 * Settings live in Project Settings > Script Properties:
 *   OPS_ID, FIN_ID, BACKUP_FOLDER_ID   (filled by setup())
 *   TELEGRAM_TOKEN                     (from @BotFather)
 *   ANTHROPIC_API_KEY                  (from console.anthropic.com)
 *   CLAUDE_MODEL                       (optional, default below)
 *   APP_URL                            (the frontend address, for links)
 * Never put keys in the sheets or in this code.
 */

var SCHEMA = {
 "lists": {
  "role": [
   "Admin",
   "Salesperson",
   "Telecaller",
   "Service Team"
  ],
  "member_kind": [
   "Person",
   "Agent"
  ],
  "yes_no": [
   "Yes",
   "No"
  ],
  "client_status": [
   "Active",
   "Paused",
   "Ended"
  ],
  "approval": [
   "Approved",
   "Awaiting",
   "Rejected"
  ],
  "service": [
   "Meta ads",
   "Organic branding",
   "Graphics",
   "Video reels",
   "Video shoot",
   "Model shoot",
   "Personal branding",
   "Leads management",
   "Other"
  ],
  "contract_type": [
   "Monthly",
   "Quarterly",
   "Six-monthly",
   "Yearly"
  ],
  "service_status": [
   "Active",
   "Paused",
   "Ended"
  ],
  "unit": [
   "post",
   "reel",
   "video",
   "shoot",
   "campaign",
   "month",
   "item"
  ],
  "billing_status": [
   "Upcoming",
   "Pending",
   "Overdue",
   "Past overdue",
   "Partly paid",
   "Received",
   "Cancelled",
   "Declined"
  ],
  "payment_method": [
   "Bank",
   "UPI",
   "Cash",
   "Other"
  ],
  "task_status": [
   "Open",
   "Done",
   "Archived"
  ],
  "cost_cycle": [
   "Monthly",
   "Yearly",
   "One-time"
  ],
  "cost_category": [
   "Salaries",
   "Freelancers",
   "Software",
   "Rent",
   "Ads",
   "Equipment",
   "Travel",
   "Other"
  ],
  "reminder_status": [
   "Open",
   "Done",
   "Snoozed",
   "Archived"
  ],
  "meeting_mode": [
   "In person",
   "Video call",
   "Phone call"
  ],
  "meeting_status": [
   "Scheduled",
   "Closed",
   "Follow-up",
   "Not interested",
   "No-show",
   "Cancelled"
  ],
  "cr_action": [
   "Create",
   "Update"
  ],
  "cr_status": [
   "Pending",
   "Approved",
   "Rejected"
  ]
 },
 "books": {
  "Operations": {
   "Clients": {
    "id": "client_id",
    "prefix": "CL-",
    "pad": 3,
    "columns": [
     [
      "client_id",
      "id",
      "Unique ID, e.g. CL-001"
     ],
     [
      "name",
      "text",
      "Client or brand name"
     ],
     [
      "phone",
      "text",
      "Main phone number, as text"
     ],
     [
      "contact_name",
      "text",
      "Main contact person"
     ],
     [
      "city",
      "text",
      "City"
     ],
     [
      "industry",
      "text",
      "e.g. Real estate, Healthcare"
     ],
     [
      "salesperson",
      "ref:Team",
      "Team member who brought and holds this client"
     ],
     [
      "status",
      "list:client_status",
      "Active, Paused or Ended"
     ],
     [
      "approval",
      "list:approval",
      "Approved, Awaiting (a salesperson's new client) or Rejected"
     ],
     [
      "start_date",
      "date",
      "First day of work, YYYY-MM-DD"
     ],
     [
      "notes",
      "text",
      "Anything else"
     ],
     [
      "ad_account_ids",
      "text",
      "Meta ad account ID, digits only (the ad account, not the Business Manager). Several: separate with commas"
     ]
    ]
   },
   "Tasks": {
    "id": "task_id",
    "prefix": "TK-",
    "pad": 4,
    "columns": [
     [
      "task_id",
      "id",
      "Unique ID, e.g. TK-0001"
     ],
     [
      "client_id",
      "ref:Clients",
      "Client"
     ],
     [
      "service_id",
      "ref:Services",
      "Service record this work belongs to (optional)"
     ],
     [
      "billing_id",
      "text",
      "Billing period that created it, if automatic"
     ],
     [
      "type",
      "list:service",
      "Kind of work"
     ],
     [
      "title",
      "text",
      "What is delivered, e.g. December posts"
     ],
     [
      "package_qty",
      "number",
      "Units in the package"
     ],
     [
      "delivered_qty",
      "number",
      "Units delivered so far; pending = package - delivered"
     ],
     [
      "start_date",
      "date",
      "Start, YYYY-MM-DD"
     ],
     [
      "end_date",
      "date",
      "Deadline, YYYY-MM-DD"
     ],
     [
      "assigned_to",
      "ref:Team",
      "Team member doing it"
     ],
     [
      "status",
      "list:task_status",
      "Open, Done or Archived"
     ],
     [
      "link",
      "text",
      "Drive or post link"
     ]
    ]
   },
   "Reminders": {
    "id": "reminder_id",
    "prefix": "RM-",
    "pad": 3,
    "columns": [
     [
      "reminder_id",
      "id",
      "Unique ID, e.g. RM-001"
     ],
     [
      "client_id",
      "ref:Clients",
      "Client, if any"
     ],
     [
      "text",
      "text",
      "What to remember"
     ],
     [
      "due_date",
      "date",
      "When, YYYY-MM-DD"
     ],
     [
      "owner",
      "ref:Team",
      "Who it is for"
     ],
     [
      "status",
      "list:reminder_status",
      "Open, Done, Snoozed or Archived"
     ]
    ]
   },
   "Meetings": {
    "id": "meeting_id",
    "prefix": "MT-",
    "pad": 4,
    "auto": true,
    "columns": [
     [
      "meeting_id",
      "id",
      "Unique ID, e.g. MT-0001"
     ],
     [
      "name",
      "text",
      "Business or person to meet"
     ],
     [
      "contact_name",
      "text",
      "Contact person"
     ],
     [
      "phone",
      "text",
      "Phone number, as text"
     ],
     [
      "city",
      "text",
      "City"
     ],
     [
      "interest",
      "text",
      "What they want, e.g. Meta ads"
     ],
     [
      "date",
      "date",
      "Meeting date, YYYY-MM-DD"
     ],
     [
      "time",
      "time",
      "Start time, HH:MM (24-hour)"
     ],
     [
      "duration_min",
      "number",
      "Length in minutes"
     ],
     [
      "mode",
      "list:meeting_mode",
      "In person, Video call or Phone call"
     ],
     [
      "place",
      "text",
      "Address or meeting link"
     ],
     [
      "salesperson",
      "ref:Team",
      "Who takes the meeting"
     ],
     [
      "scheduled_by",
      "ref:Team",
      "Who booked it"
     ],
     [
      "status",
      "list:meeting_status",
      "Scheduled, Closed (became a client), Follow-up, Not interested, No-show or Cancelled"
     ],
     [
      "notes",
      "text",
      "Notes for the meeting"
     ],
     [
      "outcome",
      "text",
      "What came out of it"
     ],
     [
      "client_id",
      "ref:Clients",
      "Client it became, once closed"
     ]
    ]
   },
   "Team": {
    "id": "member_id",
    "prefix": "TM-",
    "pad": 3,
    "columns": [
     [
      "member_id",
      "id",
      "Unique ID, e.g. TM-001"
     ],
     [
      "name",
      "text",
      "Name"
     ],
     [
      "role",
      "list:role",
      "Admin, Salesperson, Telecaller or Service Team"
     ],
     [
      "job",
      "text",
      "e.g. Graphic designer"
     ],
     [
      "kind",
      "list:member_kind",
      "Person or Agent"
     ],
     [
      "telegram_id",
      "text",
      "Telegram user ID for the bot"
     ],
     [
      "email",
      "text",
      "Email"
     ],
     [
      "active",
      "list:yes_no",
      "Yes or No"
     ]
    ]
   },
   "Change log": {
    "id": "log_id",
    "prefix": "LG-",
    "pad": 6,
    "system": true,
    "columns": [
     [
      "log_id",
      "id",
      "Unique ID"
     ],
     [
      "timestamp",
      "text",
      "When"
     ],
     [
      "actor_id",
      "text",
      "Who (member_id)"
     ],
     [
      "channel",
      "text",
      "App, Telegram, API, System"
     ],
     [
      "action",
      "text",
      "create, update, delete, approve ..."
     ],
     [
      "table",
      "text",
      "Table"
     ],
     [
      "record_id",
      "text",
      "Record"
     ],
     [
      "before",
      "text",
      "Values before (money tables: private)"
     ],
     [
      "after",
      "text",
      "Values after (money tables: private)"
     ]
    ]
   }
  },
  "Finance": {
   "Services": {
    "id": "service_id",
    "prefix": "SV-",
    "pad": 3,
    "columns": [
     [
      "service_id",
      "id",
      "Unique ID, e.g. SV-001"
     ],
     [
      "client_id",
      "ref:Clients",
      "Client"
     ],
     [
      "service",
      "list:service",
      "One service per record"
     ],
     [
      "campaign",
      "text",
      "Optional campaign or property, e.g. Crown"
     ],
     [
      "contract_type",
      "list:contract_type",
      "Monthly, Quarterly, Six-monthly or Yearly"
     ],
     [
      "amount_inr",
      "number",
      "Fee for one period, paid upfront"
     ],
     [
      "included_units",
      "number",
      "Units delivered each period (creates tasks), optional"
     ],
     [
      "unit",
      "list:unit",
      "post, reel, video, shoot ..."
     ],
     [
      "start_date",
      "date",
      "First period starts, YYYY-MM-DD"
     ],
     [
      "next_due_date",
      "date",
      "Next period's due date; moves forward automatically"
     ],
     [
      "end_date",
      "date",
      "Contract end, optional"
     ],
     [
      "status",
      "list:service_status",
      "Active, Paused or Ended"
     ]
    ]
   },
   "Billing periods": {
    "id": "billing_id",
    "prefix": "BP-",
    "pad": 4,
    "columns": [
     [
      "billing_id",
      "id",
      "Unique ID, e.g. BP-0001"
     ],
     [
      "service_id",
      "ref:Services",
      "Service record"
     ],
     [
      "client_id",
      "ref:Clients",
      "Client"
     ],
     [
      "period_start",
      "date",
      "Period start (also the due date: fees are upfront)"
     ],
     [
      "period_end",
      "date",
      "Period end"
     ],
     [
      "due_date",
      "date",
      "Due date"
     ],
     [
      "amount_inr",
      "number",
      "Amount due for the period"
     ],
     [
      "received_inr",
      "number",
      "Paid so far (sum of payments)"
     ],
     [
      "status",
      "list:billing_status",
      "Kept up to date by the data link"
     ],
     [
      "invoice_no",
      "text",
      "LWX/yyyy/mm/001 once an invoice is made"
     ],
     [
      "invoice_date",
      "date",
      "Invoice date"
     ],
     [
      "declined_on",
      "date",
      "Date the client declined this period, if they did"
     ],
     [
      "decline_reason",
      "text",
      "Why they declined, optional"
     ]
    ]
   },
   "Payments": {
    "id": "payment_id",
    "prefix": "PY-",
    "pad": 4,
    "columns": [
     [
      "payment_id",
      "id",
      "Unique ID, e.g. PY-0001"
     ],
     [
      "billing_id",
      "ref:Billing periods",
      "Billing period paid"
     ],
     [
      "client_id",
      "ref:Clients",
      "Client (filled automatically)"
     ],
     [
      "amount_inr",
      "number",
      "Amount received"
     ],
     [
      "date",
      "date",
      "Date received"
     ],
     [
      "method",
      "list:payment_method",
      "Bank, UPI, Cash or Other"
     ],
     [
      "note",
      "text",
      "Reference or note"
     ]
    ]
   },
   "Costs": {
    "id": "cost_id",
    "prefix": "EX-",
    "pad": 3,
    "columns": [
     [
      "cost_id",
      "id",
      "Unique ID, e.g. EX-001"
     ],
     [
      "particular",
      "text",
      "What it is, e.g. Canva Pro"
     ],
     [
      "category",
      "list:cost_category",
      "Salaries, Freelancers, Software ..."
     ],
     [
      "amount_inr",
      "number",
      "Amount per bill"
     ],
     [
      "billing_cycle",
      "list:cost_cycle",
      "Monthly, Yearly or One-time; yearly is spread over 12 months"
     ],
     [
      "bill_date",
      "date",
      "Bill date, YYYY-MM-DD"
     ],
     [
      "repeat",
      "list:yes_no",
      "Yes: repeats every cycle until end_date"
     ],
     [
      "end_date",
      "date",
      "Stop repeating after this date, optional"
     ],
     [
      "client_id",
      "ref:Clients",
      "Client, if the cost is for one client"
     ],
     [
      "paid_to",
      "text",
      "Vendor or person"
     ]
    ]
   },
   "Cost rates": {
    "id": "rate_id",
    "prefix": "RT-",
    "pad": 3,
    "columns": [
     [
      "rate_id",
      "id",
      "Unique ID, e.g. RT-001"
     ],
     [
      "service",
      "list:service",
      "Kind of work"
     ],
     [
      "unit",
      "list:unit",
      "Per what"
     ],
     [
      "cost_inr",
      "number",
      "Cost per unit"
     ],
     [
      "paid_to",
      "text",
      "Who is paid"
     ],
     [
      "effective_from",
      "date",
      "From this date, YYYY-MM-DD"
     ]
    ]
   },
   "Change requests": {
    "id": "cr_id",
    "prefix": "CR-",
    "pad": 4,
    "system": true,
    "columns": [
     [
      "cr_id",
      "id",
      "Unique ID, e.g. CR-0001"
     ],
     [
      "requested_by",
      "text",
      "Salesperson member_id"
     ],
     [
      "requested_at",
      "text",
      "When"
     ],
     [
      "table",
      "text",
      "Table"
     ],
     [
      "record_id",
      "text",
      "Record (for updates, and for a new client)"
     ],
     [
      "action",
      "list:cr_action",
      "Create or Update"
     ],
     [
      "proposed",
      "text",
      "Proposed values (JSON)"
     ],
     [
      "summary",
      "text",
      "One line for the Admin"
     ],
     [
      "status",
      "list:cr_status",
      "Pending, Approved or Rejected"
     ],
     [
      "decided_by",
      "text",
      "Admin member_id"
     ],
     [
      "decided_at",
      "text",
      "When"
     ],
     [
      "reason",
      "text",
      "Reason, if rejected"
     ]
    ]
   }
  }
 }
};

// Lighthouse logo for invoice PDFs (backend/assets/logo-invoice.png)
var LOGO_PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAggAAACGCAYAAAC42XLiAAAABGdBTUEAALGPC/xhBQAAACBjSFJNAAB6JgAAgIQAAPoAAACA6AAAdTAAAOpgAAA6mAAAF3CculE8AAAARGVYSWZNTQAqAAAACAABh2kABAAAAAEAAAAaAAAAAAADoAEAAwAAAAEAAQAAoAIABAAAAAEAAAIIoAMABAAAAAEAAACGAAAAAJ6GHiIAAAHMaVRYdFhNTDpjb20uYWRvYmUueG1wAAAAAAA8eDp4bXBtZXRhIHhtbG5zOng9ImFkb2JlOm5zOm1ldGEvIiB4OnhtcHRrPSJYTVAgQ29yZSA2LjAuMCI+CiAgIDxyZGY6UkRGIHhtbG5zOnJkZj0iaHR0cDovL3d3dy53My5vcmcvMTk5OS8wMi8yMi1yZGYtc3ludGF4LW5zIyI+CiAgICAgIDxyZGY6RGVzY3JpcHRpb24gcmRmOmFib3V0PSIiCiAgICAgICAgICAgIHhtbG5zOmV4aWY9Imh0dHA6Ly9ucy5hZG9iZS5jb20vZXhpZi8xLjAvIj4KICAgICAgICAgPGV4aWY6Q29sb3JTcGFjZT4xPC9leGlmOkNvbG9yU3BhY2U+CiAgICAgICAgIDxleGlmOlBpeGVsWERpbWVuc2lvbj4xMjAwPC9leGlmOlBpeGVsWERpbWVuc2lvbj4KICAgICAgICAgPGV4aWY6UGl4ZWxZRGltZW5zaW9uPjMxMDwvZXhpZjpQaXhlbFlEaW1lbnNpb24+CiAgICAgIDwvcmRmOkRlc2NyaXB0aW9uPgogICA8L3JkZjpSREY+CjwveDp4bXBtZXRhPgqqn91gAABAAElEQVR4Ae2dCZwcRdn/a3Z2NwlJIOG+AhsElFNAEFRUwAtRlD/eCoIvCPiqiCfoq3iDB4egeB8oKoh44QGiIggIKqByKJBAQoAAAQIhJNljjv/zfbprtqamZ6Zndq7drfpsb3fXXU/V1POrp556OlMUZ4ILFAgUCBQIFAgUCBQIFHAo0Oc8h8dAgUCBQIFAgUCBQIFAAaVAAAhhIAQKBAoECgQKBAoEClRQIACECpIEj0CBQIFAgUCBQIFAgQAQwhgIFAgUCBQIFAgUCBSooEAACBUkCR6BAoECgQKBAoECgQIBIIQxECgQKBAoECgQKBAoUEGBABAqSBI8AgUCBQIFAgUCBQIFAkAIYyBQIFAgUCBQIFAgUKCCAgEgVJAkeAQKBAoECgQKBAoECgSAEMZAoECgQKBAoECgQKBABQUCQKggSfAIFAgUCBQIFAgUCBQIACGMgUCBQIFAgUCBQIFAgQoKBIBQQZLgESgQKBAoECgQKBAo0B9IECgQKBAoECgQKBAoMB0p4H/MOVNGhASAUIgjELE8clnK8DL5KVAYNsXcUyYzMF+6Ojv52xNaECgQKBAo0FYKuAzVey69lh6kJt6zvnp+Wt/Yr8jdhjt3fUwI0/ikiMPK0ltC2Hx4l+ei8PhiXu9FwzM8H/+86Zu1wMg/m9CUA4RizhSeukuYhQCD7EyT6ZsZPRt2IuTK9AlkkDC5R+8ACPy5x5eGEScOk5AoTB/Cv16hQGGdGXvolya3/EIzY8dPmL65u0s3lQ+HXqlqqEegQKDAZKSAy5hs/WO/mLEpY9IgNy7MCk/r598Jws/6e3Gr5S3+ESP149t3m5/cS3nEYTFTLZqIsUYMlmd7kXMufofhWn8YcE7CeJd8C2NyH42eJVZR88VP0hIm8Yr6TF5cY8K/Ja0hjoQVrP94fOJE6SU8/1RUNvyY8jSPuA4xKFA/BQYS39aTfMXN3PMik527mz7zr4wjFHOrzfBtx5ri8IMCENYT3j+oICHTP1feZwv/mC33ObLYnCMp5Z17dpbEWU+eBXX0yx1QQVzxGwcZUgwr1D6Ks4ACkCFwowQoondJWBEnAhvibUEIj8E1TwEZRGPLLzIjd5xsCiMrTWHdUjNz1/NMdt6+QuLB5vMNKQMFAgUaoIBlSG6SBD+fWWl0Gw8m4Dy7YYn+cdyyMJuerOxzwl29fH+YobgCd8JgRvGdZ/UnRJgcjM4yVMsI9R3mRNyI+RXxU2ZLXqQTBmvTKcMjH2GcMFoc5WmciIlq2lJesV/MfKMyLLO18bnDcMlXyipIvoW1Ud5Sc6WJrrIJl7K0ftQtvrQt8qxtj+sMLbTOBXmycSW9tjOud1zChG+Qu5ZjrZ7GZQekeiNlMcsAgrRIwM1DyjCUFycVHPu5QZk+JAZkJVffgPBzAQO8AwiE4WQEMAA4MvFl+gAbAijwF3FGph+gEQEO4mYEaJj+9TW+AhCYloAVkYXrPSNlaP5UMgYYEdBwwIcFHiVAApWIT/vj5+gFj+nj8qvN6L3fNKOLPiHje42QccAUVt9qhv91tJmx61dN/0YHCI1nTB96hJZOEgq4M477LNUvMTWa4oYlPKuX9efuPCeFVfjFZcRllq9I47yqpomZiDDNiGkQEb+Y8ZQYifgrE7J3GAuMKmY+umJkNWkZHMxNnpVJwmQlvjJEGKt9t8+8j1/F/HBcFkWIv9ZlPE3E5GIGXVohS7gw01LeMNWkdMJoi6x8cUov6h+3We+0j/ZHfhEjjsPxK4XFfmVp46w088p/Os1Xesfzf1JASr+yjMteJIMq7+rthMG/es5BY3i4U8/Yx6sqzF0iweDL45bFKw8icy5BRnkGBS76z11/RPY1DnJf8Yp2KSiXvXArRYDh94uXSCUAEirVYOsDcAGwkCsjYVbCAeAQsAHgyAgI0WfS2O0SYXwaPysMUCQdGRhhH+XRGspyt1Coi60H4fFVAh6E40ecSeJyq8zIknPM6N2nSbfID1dBndRdBmxh3T1m+Nb/MTN2PscMbPoK8Rvfh5okrQvVrKCA+yuzz3LXR/tOIvsc33Uitpl5YcS1XvpgX6y/824jxvlVMFONmhBfqxT7KzODiQhT1RVZvAqzz7pCRVRqmSdxYbhc+MGMYZi8wwAlXwkrMv6tn5YBU2RVSrwoLGKA8hz7aZgy5ZiBEk/DmPeilZcy8dLqN4pXqrfGpQ60hTDq596pl5Rfqj91ET9WtMosJUhpShugj73wx9l3P5z3KEbpv+tlw5jOqrhSUOmhSkS8S3FKD3Fk/93mkeCvXp6/zrfwp6gQL9RmFu4tpACQoQXOdpXc7aOfq+fvvcax7UjlR86PR27FEfmNsK9SG2hofn6m1jMjwEDBgAACAQcZlUjIHaBAmLtlYrdRFGSwlcK2CdIPgIjcASQKOgScwEQVpACmkGrEYCMGFhkLIOwd4thney/52crbe0ySVt3GVprhxZ81Y0vPUVpGdXUyF5BQHFluRm49wZidvmAGtniDtFNA1pR1dqy5Dazip942zLuXmKnnz+BVL+tPOfaZMPts/aP3ZBEv8W08/04YF78ZIsW/Hd5gnipqtcwRBkR4xLgi5mYZFMxRwlwGJcyw5KfMLWJYpFf/khiXPNwLBhuvOktMFGYqcUppyCtmsDHTjVbE4mfboWXa1Tbx3frRZmmPMlP8aZeNE8WrEO1SXslBq9g5j9ar5t2J7zyWkpT9gsteSlHKH0pxSg8Sbp/lro/2vTxp1TedX5w0+l4e2wktDwhvgQIxBVoEEFpFz6QhK36ut/ssxXqvVSoik1VeJgcRr5uxeB1TNkF7yeJfvf3xR7wcUrHFwRaKPCMmElCgzyrNEGaqWydzFVCYAQEXfUgz0OVg+wSJB3EEZMTbKyoRYUvFbqGU8mY7hfJoOxIKq6uBlIMWO/fSM3GTulOmyZGHzOhdHzdj931LkgJiuBKctKeYEyBx+3vkvtYMLjhKoor+SSon1FLmYiNb6jnvJZrbsPiu/p4fTEK9+OeFxflEPWnDKEee9dX62XvMQJTBwEh4jwGnMhXiiV8hvmt4FC9i2OOMTZmSMkOYkfhresYWzBcmGfsrLSyTJD3hNsymk3dlpKSrcsWr3CjvKI4+x4w2qoP4a/5SD41vV5ww17hNSjPaHbUrolP0HoEGiadh9k48mzZ+hmZ4ea7ub7BuBC/Daq9l+bgv7jOJ43e9OWGJv4/x6NWKreXv5F4rWggLFJiUFEjiKJOyIbUrLT9jH0Gn+GWXR2FmtFsodpaMpl+dSK0XFZFn9xUvLZ5/KmWAQcPks+Ivd6QbAAhV7IwlE6qvIc9ILljJ2+0TBR2Rvobqbaikgy2XmSa7/h4i0XAZekG2Du4zo//9gJxYuETKiUEHFarmmERFQWfkjg/IAm+lmbHwRMlzXrXY4/5jj5n8U3dE78rsoIAwFmWAMCKYGwySVWnMDJWZCVPTFSlMLo6jK1d5ZqWr6aN0mgdxYv/xPC0jlniEKRDgbpm2W77LqMmXi/QwwfK0Uf60I+5ny2S1d+nkKEwiaBzi6VXyt3E0QjQmiGIdz+WDzIaUe1eJU4rsPmjcagmS/D2/0mvpQeooYxQn49fxjfzC/0CBQIEpS4FpAhBa0X9MjXJVmyE9f+81roDlDjAyGJPoa8CX8mtEshGv9mwUUsiz+1qGcbQAJm55AHSIdGK9vS+XkwjPJqW64lrRK7j9RJN75EqZ4wWEpHUwBCl4dPFpwiOfNDO3/4gITzasmTr32LVm+JajJBkVgyHHzJdnbYhtiX8nW/Gz3rwmuRRRSFZG97KXhExL4aUHJwfXz/HWbLwwP+sIDUa+GjWKXyeVn0t4DxQIFAgU6CoFAkDoKPl9FiHvJS+7SiuvUCm43Nt7E2acXydMltV17ESxaVTsHLDtMLDFoda3sbugl+Lau83YymvMwGavrpm2iK7I2JPRFoZW2q25PJehm4Ss3OgJwXiliFIlZfAOFAgUCBQIFGiUAgEgNEqxnowP67RXXEEBBoPbvtNkFr5nYjUWcXkkfq+XjZSvVYiBTr3oITxQIFAgUCBQoKcpEABCT3fPBCon2wRqvGoCWWjSmO9PNJuQPlAgUCBQIFBgclEgAITJ1V/Va6uKcdWDdZNf9AlUN6CesB4dBDFUFYT6tegZwgIFAgUCBaY2BQJA6Er/isad7smjeYdc3nO+VylOHFDaz+c9vvoQ7fsJx/MtiiLk6OLTRS/ykbjs8bCyJ4DG4HwzY4dPigRCTk+kdpIuuECBQIFAgUCBKUOBJgBCrzACtx4OYywxT9tHDhNVryhuZJpZPGC+msa5W9sCypgzEsUyX+JE1hY1vaaTsBT3qDw5bUBeeh6bZ6xEcuRRugE/wvQoon2Xu9otiMLU5oKmjeORXm0oSB5ySiHDl7iqObGxnXvwQpNfu0xiRDRIjirnEGZuYWY8TU4uNAIQpB6Z/o2irG32JamG21f2We72cfxBqmQ94/CMfae2PJO5PV7Koxsu7+o8P32Vf1ovL8wmKZVb8kh4iNNWy6KUom4EiWmJVErU3INfVIuyba4ykzFVINhk7LVQ585QQDiP5ziepo6Zx84+8iPS3xH/hDmpt/PDKoWRkBeJIEwzQ1x1cTrCypipvBcljvjp8TiHEUcMlXSkiU0g21WyMlnyhjHGd40D0yUNTFf8lbmSv9gb0O9CxNYO1eohTJf0+MFoebcX9gni8Niv9H0J0sZp7D2jfsSPDSeV4sh7qVwJJx11o1zqSzv0Paqj1lPBSRSu8eQ9Kjv2U/pKsmacmpeGnlKXak76Xy1MNlhO3+ztzcC2x0uu0J8BwrFNHEceeZJLz3TyyNHH+Pijhssr8dU/SltKY9PbsLK8bB7kTTqOVnLH2XKjshRSxB+OibZZoljj/+Nxb+OQPm5BdKcMYpMTD87llkkUwuK44+2w8QmnbkTTSFF8vKNE4/5x+DgckviaxE+niaP0kqYsvgbF8RPS8suLnNzdcLqxWpjrr4m9tNav5t3mbtMSWSugqaJx5PvFQWXxbDI77mwce3fzjP3K2mbjcXfr4vm7r6Vnzaj0Fh46TYFA/3ZTvJxTwLRmDQlDEgM9MNqY+WZK1vcs042YXOTvMjmYpGV2PHNFDFiZsGWsMGzrr3lbRkq+MGCqJZcyV5j3uF/pQ02SV8TEx8Mswy4ri3gKVKgXA4q786wMjfpImDJse2836adW/nwiNPv03Wo0ionaTsB20nbfx9laOVO1Wcbp9bU8XeTl5FmKk+DnM5c47viHb8jb2qSIQYIFJ8rYPb+ysChtxOgAAZQP8InuETAiTvyudbHAKI5fys9JY+Pb/JSObj20EdE/NSdMGU64pnPKLIVBc1tPW54br9KvdKKllEdcTqktkkYXGdzdMOfd+tt4cVq92aZoGHXDw+Yjj6RVP/7Zi3CcfZe7WMWMRhR+OLnbcvUZLydfLSOOpynj+Jqcf94FTTUsSqMkLnmUAiSOTWfzju8aJYpXFaSVyiSNuDivKJX8ZzojjnpEvvFL5E9wWbgXJ6p0eVxN4sXDLypEn0rPRCuT8LnxqJzNJ04m76UiNUwbEAe6ce2zhOujfY/zd5OVlSHx3Ki22HBPQQFo5/4eoiRw4pLDkt+MHT4lnTgaMeXSKhrGDbO3Fyty8dPVb8TIMyomFz9h6hm7KtacpTeVMdOr7nOp2PAwLShg+99rLN6xcx6tV8fu3Sy7Y41seUHxbFya9ZNmZz8OlfDildLbCsLarTQIQEB8uUoTWPQ+Drzi8Io4pCXPKA8FDJpH7KfxiVAeL0okfqVwGycuJyGPMqBV1p7IOmdJOqZpbd7RPQqjDnE5bjuIr2m8MBvX3hXgRHlofiV/p+62bDdM/CK6xBK0Emhz60PVbNu544hvn23cOE7JZLm823RaPyc+aTUecSS9Ou7kxQv/eNeXKI7WlTDi4B9fbnvws++alH+MJdLZm40z7mND9K7pNXqcwiaO7zYzey/Fd8NTponTah9okZJOk/IvzsO9l8Lc+smzBWpl4TY9cZ3nivrG4fB3eLfj8Bl38knl7Ib7j7+Hp0CBQIFAgaoUiGGVLgCqRooCGkRgaaKniVOnViG4UQooM4+ZTfwc8ST+u5fH6KNIEsWNA1uM313/0jNZOiChBAyodAQSNFvy0Hj4l+dfKs/mqXfyjC/ebRn2bvPW96icElixcQRIRcCKfHAeoJV4ChpLdfPLccq37bJ5+3WTOpby0rikJT+nraV2RX4lQFcqnyRxOs0/Thuni0CqqAUMllvMLQcItDO4QIFAgUCBQIFAgSQK6DZsHIAulbiJALWJpI1rEW6pKOACAhLIO176L4JpAI5MVrbsHVcJEETbPU7pREt6lK5txL6/l0Vx5EHZqpRvENQdXkXTN7ixqCSk+GCQV0Z4dSlgB4TrV+1ZR061wODfJgrkco6pbKeMPtEF4gouUCBQIFCgOQoAxeRyEZnz7DyWZV8OEAQc5Ff+Wb4YW49xgzTWM/0bvlhAQjniKMu9xsvY/eeb/BM3S/ryPY+KJPL1voGtjzD9mx1WERQ8GqAAX0U0fDkxheMriyqGShE3RGkJBdasWWNuvPFG44OEvHxGesGCBWannXZqSTkhk0CBQIFAgbQUKAMIxdxqs+6OU4xZt1TS12LcwkBmbmNmP+c6UVZsDiDkHr/G5B++TBBNNewSNaGYL8oXCp9lTAAIafs0MV6Rjznl10pYbXprOFIk3a9KzCp4toECK1asMCeddJJZtWpVdKImLmPdunXm6KOPNqeddlobSg1ZBgoECgQKVKdAGUDQaPlV8lW+VcInagAEUdDI9IvZ3mgTo3rutUL0RIRE0CONNSJybKtWXWokDUEuBRrZNmgkrltGeG6WAkgOAAlPPPFE2XYCkoXVq1c3m21IFygQKBAo0DQFKgGCHlGUVaarjFKRvWhD1gyvSBA8AgUCBWpQADscWbGqyeXqG/CuNjpqpA1BgQKBAoEC7aBA0HxqB1VDnoECgQKBAoECgQKTnAIBIEzyDgzVDxQIFAgUCBQIFGgHBRK2GNpRTMgzUGCyUEDOBI88JOo1OTEasumEjvJOlhaHegYKBAoECiRRIEgQkqgS/KYtBYpPLTKjS842I4tPM8Xh+6YtHULDAwUCBQIFggQhjIFAgZgCRTneO7z44yb3wEUiOegzA1u+yWTX2z7QJ1AgUCBQYFpSoHsAARvQepquzpG6NHGmZdeFRreSAsXh+wUcfNqMLf+JHNCRn4V+STQI2FpJ45BXoECgwOSiQNcAQqZ/pnzZWcwn1zGUpCgiMzi5qBpqO6kogNnvkbtPNzmx7pnB5kY9W1KTqnWhsoECgQKBAs1RoGsAIbvRwaIEtrVMxjUMMtEmURbrW/+ZzbUupAoUqEOB4ujDZuSes83Yfd+QmCIxUMBaR6pVJ88QHCgQKBAoMBUo0DWAMLjgf4R+TMT1lmtp4kyFrght6DQFimOPmdGl55mxe8+Jh2K9sdjpGobyAgUCBQIFukeBrgGECBikmZDTxOkeAUPJk5QCY4+bsWXflhMLZ6iUqq4ka5I2M1Q7UCBQIFCgWQoELaxmKRfSTV4K5FaZ0eU/NKN3yweQ+DBVvW2uydvSUPNAgUCBQIGmKRAAQtOkCwknJQXyT5nRBy82o3d9whTz8hGkAA4mZTeGSgcKBAq0nwIBILSfxqGEXqGAfO567OFLBRx8TL5Y+riAgy7usPUKTUI9AgUCBQIFqlAgzJBVCFPhLacpOFFRLIzKXT5BLZ+8jpxgLFmFZvrkKCaXMp3pqDchyqQxjUxB6GQi+mT0ZIAMs76BeLXeJUxaGDa5Ry43I3ecIqaUV0R2Dio62feYGv3Ip6QLhULpsl+O5KuRU/FrkbQ1n8+bothasXfbZnt3v5jp93p4710K2D6145l3HP1pL8b0ZHZ+G2kr49ZtX6fGb/cAgkzYxfy6VP2Yyc6OmG+q2C2KJHvT2OQvrFsiJneXy1b1cnl/NFp5ipi6WBSgIGwwAyDomyW4YH1jBjcyfTO2MJkZm4vXtiYzc4HYepjfWIXIuyAAJMFlsutJWTMSQrrjxSq8OLxMaLQsopUcGTSjT0j9nzImH9FHCCC0kf7r3yCii9JmyGRmyYUdjE44thXu/boqJBZHHxEaphv2bEEUc09IN0eTUENVlc+h65ioe0qnoVxTRX7sscfMAw88oNejjz5qeH/yySfN8PCwMkwmmxkzZpjZs2ebDTfc0GyyySZmiy22MNtss43ZdNNNdSJKVVCPRFq5cqV5+OGHzfLly7WtvK9atcqsXbvWjIzI71j6jwl1cHDQrLfeemaDDTYwG220kbZ9yy23NJtttpk+d6s5MAD6x3fUe+bMmWbWrFl+UEffGTdcSW7u3LkKMpPCWuG3bt0688gjj5j777/frFixQvuXvl29erUZHR01gF/6tr+/X/uW+my88cZm/vz5ZquttjL0L2O8lx1tpG38Zm0bH3/8cbNmzRqluwUIjF9+s/PmzdPxSzu33nprHb+0ux0u3UzZhpJzK68x+Uf/WH+yltVo/xavN9kNntWGWlRmWRx52BSeutXkV99qClxrBCAADnIr5VoTr5JhGA7TEGYgDRFBwgy5YISbCjjY1vTN2dFk199d7nLN3r4+cxfJxOh939XyKvbGZXWe3eww0z/vOZWV7qSP1LGw5i5TePIWodG/hVZ3KkhQ8JRfJeBAlP6KBYc+rMIzkYRFQFTf4CYCDqDNztqnfdKvfQIW2uYK68zo/d+X44znCF0BBylXF9KG3PILTV7GacNOJvZMdpYZHHqvAKM5DSdvJgHM8K677jL/+c9/zG233Wbuvvtuc9999xkmmqeeeqo00bgrLkCCZZhMpNtvv73Zddddze6772522mknnYyaqUsn0gB6Fi1apNedd95plixZohMs4ICJlUkXBsLkap0FCTBcC45gIgsXLjRPf/rTzQ477GB23HHHjjMU6vy1r31NmR3gzbqxsTHzwhe+0Lz0pS+1Xl25//WvfzVXXnmlMmFbAcYRK/W3v/3tCi6tf6vujN3bb79dxzP9vHTpUgUKACnGOoCFOtjxDN0GBgYUUNm+hXlut912OqYZz/Rxt8GWpQ+SrXvvvdf897//NXfccYeOY94BCLSR8Usbk8Yvv1naCEAA1D/taU/T3yttpL2Ayla5rgGE/KobzMiSL8t8XXvCLggh++bu1naAgDW9/BM3mNxjV5nCqptNYe1dIi1YKVruMsHob1b+2R+vfS/1AmBBRJoCIIo5WT0PP2DMk/80mcdmmdyMraP6b/g8k52/v8nO3V2YlGxFJLiCiL7H7j03AgjGo0shL4x1oTFdAwgiol59u8mtvNrkH7tawVNx5P5ICkTzLU0sjUrti4BUUfb/TX6NyQ8/aMzqW4Q2fzI5aU92g2eb/k0PNtkNXyiGszYppWrJg4CVseUXmbElZ6kUKDU40MYUTe6hS6Qa9IMDBtNUDIA0uKEZ2OZ4yam9AIEV8j//+U9z7bXXmuuvv14nG1bTdgK1okmX8dAEJigYKJMRK28mKfJg0mGief7zn28OOugg88xnPrOtK8Q05HTjsJK8+eabzd/+9jfz73//W4EQUhImVJgF7XQvN61tM6tP4gKibrzxRmUatJuJdo899jDPfvazzV577aWrMzd9u55ZEX/zm99UaYfbT/QhTK/bAOHvf/+7+fKXv1zGeKAfdXv1q1/dUoAAMACQXHPNNTquly1bpmPUbhUB8mz/+v0BoAIcMh4AFPwuYJabb765ecYznmGe85znKOCij5E4dMMh8QAUMH65APO0mTFZr43++F28eLGhb+bMmaNShJ133tnsu+++Zr/99lOQ3wow1B0q0TMiGRDZtEy9HiP0e00Y4/h+vx/YgndhWrmV15rcit/IavEvCgxUPA7DQzKQdsVJVSxzVGZJtUW8uXaR5LlIV6LZeXub7CYHm/6NXywShWdUVL741O0Sd5n4j696SpHaTYdSQZUPSFVyj/7e5B7+lck/foMpjj4URxL6cAogbm9lSsengjayAhDAUVhzhwKz/k1ebga2PkLAVIusZorEZeyhn8lRxs8LTZc21o9xtYt2m8RpRrpH2TOULTThQumiNxmLldXvf/97c/nll5t//etf5oknZDtEHCu7NBOgZUZ2z5YJ6MEHH9SV+E033WSuu+46c/jhh5tDDjlERZpNVrMlyVhZwTj++Mc/6qSIxICVJAzDipjTFGTb7MYFKAE8YEZM2ldccYWChBe96EXmec97nm67uPFb/QyzBQwA9tz6AXpget12jAvq5zrqbBma69/sM/n/5S9/MZdeeqm5+uqrlWnSdsZm2v51aWfrQR6ABS76FuBx6KGHmpe//OW6/WDjdeLO7/XPf/6z+dOf/qQglzENYJhoGwFFgAUALyAfCSDg/sUvfrFKT6Bfs657AMHWWMXz9iXpbpUBk8Im5ldYu1iY3i9M7sGfi7j8X9G+eaOgoFYVlClGAKg49ogoyV1m8kgnHr/e9MuXAvs3Okhmc9EriF1OJBhFEeFnUOjzXaZ9dPCLit4jrs82Qu7+HwidLhU8d08cVAfUJWdY7gtt9IhhUbYp/mvGhpdq/oPbvtNkNzpQ4qZBHeVZlt7YHnj4NwIOThcAsqgpcKB5af81UQ8FBk2kKzWg9gOTHpPpj370IxX9skdbDRQwkSe5pMkUP/LhYlX7hz/8wSC+v+eee8xRRx1lhoaGkrJqqx8T6D/+8Q9lHDBu6gJDBwCxgm2Fc9tN3oi2mcyRyDDJskpGqpAGdDVbH+pgL5uH/279u3FPqgt+rXBssfz0pz81F1xwga6oLdOs1r92TNu7rUO1Otp+A0ADMNmGYxV/zDHHqLTMpm/XHQZ+1VVXmUsuuUR/t0j4qCuMu1obG6kL+VgQwJYiIATpGoDoNa95jXnZy16mejeN5Gnjdh8g2Jp0+J5/4nqxpPcNkRxcJiviR4UfCcpqRFrQaH2VGcqiUhT5xh66WBjXnbKyXayfFM4MbiYBomn+xN9NJnk+b7S0icXX331GpAXXiGLf2aIrckW0laBgrjWTwngFJT+hezEvpwxEQkFfzJATItmNXzIepcGn3KOXCzj4jGyD/Ke9fdpgvVoRnVXzL3/5S/Otb31LVyHsUfqTDH527xI9AyZIJhAmVC4mYEAGK0A7ufiTPSABx77o17/+dcMk/p73vEf3OFvRjjR5MKH/5je/MT/+8Y8VJND2WsDAto+7bb9lGjaMcmmz9ffbzTv0JD3bLkgVbrnlFvOmN71JV54ovwXXOgowrhhf3/ve93Sri/61DN2WYvuTPiEMZT3ujG07rhnP7kUaO7ZtPnZMs6V2/vnn61bEBz7wAV1l2zitvlPWxRdfbH7yk58oMLFtSCrHjlHi2PrbceqGWT87jt28LMDnt/O73/1OAT7SBcbvwoUL3aipnqchQJDVpTC8MflAT27lVcqY2woM/G6IV835Vf80BdmPL4q+woCsmjP9c0WKcTuzl5+iJe/RVwrJOw0C6RddjD8pgMpDI1bzMcBpSWWSMlHwIWLLx681w4s+ZWaKcl+2CX2L/GNXmtFFnzF50QFpFy2Tqt8JP1YiMEv2gxEnMknaSY/yYfg4NPRRXuJi/xWtZ/ZimWRYIbPfidSByQsG+NBDD6l4m7x8hgmzRMkRaQXpP/zhD7d0z1krnPAPkf/3v/99c+GFF5qlIh5mMvSBkE1mRd0wDLS50VqHkaPIhR/tIg4ifGjIKgvGZJU3abNLR/LFj/JIg7QGoMRe8ZFHHql0tWWHe/MUAPB997vfNV/96ld1e8zvX8Yb/Wb1CIaGhvRkAidtOInCHju/ARgq/UR/orzKuLb9hY4Nfcn4sY40/A4A2qT91Kc+Zci71Q6ACZD/2c9+pr83//dqy7Pjl/bQLtrH+F1//fW17baNbMMg2YP58/tlHEPDpPFrxzOSsK985Su6bXjCCSeY3XbbzRab6j7NAIKAgxW/NaOLTxNR/9+FQDJo2s34ErtBGC6rZtnLR4rBcc/sBvvKu5zPV0aZmGhinhyP7JuZIg+pG8p9S74gNBIm2xapQbVqSNlSXuGJ66SPTjczd/2KnAbZplpkzx9wcZ0ZWfxJqfffOlxvryotfmVyYxJhJXLGGWfofrk7mTLJ4QAEe++9t3nWs56lolM09AELKDExydgJl0mFiQZRJ8wXZS6r4MjEaScX2wzemYABJ0xe73vf+/T0gw1v9Z1thPPOO89cdNFFiYzDlockBDrQbk4gcKHFbY8t0m5Wm9APGtE2mAjggLajx8AEyukPdC9s25lwrSMtFwyHOjExv+td79ITHzZOuDdHAXRnoCkMj/HpOsY74G7PPfdUpTsUC2Hi9C3ME2ZKv9BXjGsuJAiMa0ACwJetBMTsKPLR524Zdkyg88AJno997GMtPbWD8uFZZ52lW2Mwdvf3atvJ+KVOCxYsUCVKFClRlOXIMSCX8esCXNrH+AUYAOpZJLBVwsURScLdNlIO5bIg4LcLbT70oQ+pjoKtQ717ea/Uiz3Jw/OPsrr8tDCQm4RZgijHJ4LGmmZX4fZOapuXvafIUcBJESXJ5RcIc/urLO5RSGogfYoiSlGw15DGciA/OE4brBKdjFTgABrI5ZLCFqpNGUfu1rv2nUR9qhQ5et93zIyn/Z+8Jp/6cPPB+NGIgIq8KJySvm10dAvt0DOTIHuYZ555ZgU4YJJhwjzggAN0r3GfffYxQ0NDOrFUqx4ra2wfcKwRJTyU8VByROERkT7M0p9oAAlMdKyIOAp52GGHVct+Qv4AlrPPPlvBQbWJFeZB/Tht8dznPlc1tzmeyEQLIPLrnlQh6AYjQSoAQICJAJIADEy0PkiyE+0Pf/hDpcPJJ5/clMg2qS7T0Q8J0bnnnqvH+nzmSd/AJF/1qlepMiEnaRiv9Zy1EwDDZ6XMbwIdEn477P+zVeT2KyCBsUSf7r///uaVr3xlvSJShTOGvvCFLyg4AJj649ECesAs45drl112Mdtuu60CA+qVxgF6GL8ABHvyA3ANWHLzoM20k9827tRTT9XjvGnKmDYAoSAi55G7JwIOZJVmmaAY/4FpqZEkGGqRMCwtjooJgFzE4tMyR0ACxyNFGbA70oykYSINrSfJoM04kUywPaIGofpE4RKJjFibLOafFLyzSp7lewescIVO8k+T1P1H2ULP3H3fU12EfjkeWs8VRBqTW3mllCV175NLfiRJTquhACIp1POTNibn4sXzX6UOGU7pNJe6LDcmT1YKrEZY8bqTKT96GCP7i694xSt0FeJODGUZ1XhhG+Lggw/WSZVVzLe//W2ddPyJjXdW0IgsASJIKFrpyBumwWrHrubd/K0EhPPtTPwc/+M4IvVwV/1ummrPtIXVKBcSF+wNIElBERJFNiZeaOnmy0SLJAWFOlZ2bLdAu+Aap8AvfvELw0kZf4wxpmGU73znOxWEwuybdQBhJBDYP2Bcn3POOXoyxwUJPMNoOWYKSGA7biKO7Q0rOQAI+L9HwA/bCAceeKDqtHAsEQmYHy9NHZAycHFqgbozhgEBjF+kDC5tyZ/6EM423Cc+8Qkd+/XKmRYAAYuII/eIyHzldcI8QGcpGRXUgxFK9MzAhiLuXmj61ttWDCFtIfhgI8kLhigkZOUv1voKomCHPYXCuqVyvPFe4XHCIHH1mG298CiX3vhv6TFzq8i+w+ydTGa9IbFhsLE0E3rA3Mek7QIQsES5ZrHoVtwmJxVuExqJLYS0bRWgURi+z+SWfUuMMO4ttK69PZLJzjEDmxwiAAHGXMVJ2XmxwVAUy48RYKkST70FhUu5WMaMDD/VilsZlukXWtSpc2WqSh9+5Jz758ib+4NnooGxMZFyZKsVltRgtJxWwCbAaaedpgpObpnUDoCC2JZ91Xe/+91lDLSy9ul9kBacL4pjrOaqgQNy4yw7gOglL3mJSgzSl1A9JiCAtnMhymabBpBCO2FY7uQNQ6F+hLOqbfd2S/VaT94QthQAWdDWZdYwMMTqjKu3vvWtLdvGwrAQvxEAA0qJnFJxgTZjnCO9XADtZh1bd9/5zncS20ae/GYXLlyo4xcJHBIwF4A2Wy55AJq5kO4hjeBEiNVTsvlakMBW5dDQkDnppJNqShpJN/UBgmjEjz7wA5OXY3qRSwsOWCHLSlCs/mHMJzvv2Wq7AIBgAAtZMW2J6FsZoiiHyb59MScGWAQkFNYJOHjqP3q+P7/qRmWUEUNKW3Zc1V67CTjIiAGg7IYHii2Hl5i+9Z+pVhABT0nSjyLmtEX0zzHG/ONXyymFXwtgkJMF9Wxf2HYLSMg98jvd7sjO38/6Jt4BbYPbnyph9Fs1lzGj93zO5NYukfrWGvoiNxAJxMBWR6pxq9p5JpUl6SV/NRGeFNyAHz9qq2hlJxNE4KzgP/KRj+j2gDvJNpB1YlQUwjjWx0qZ/BHDu/lTByZyGOTrXve6likssr2BNjuTrA9KKA8/Jm+OprEt4k7wiQ1p0pNJ9s1vfrPqMqBAxx41gMAHCQA2JC2sTqFDcOkpwP48l9+HMFAkWdAfpt5qh/Ev9EcACYxv+3uib1Fepa8BEm5fN1IHdCoYE4Bdfwzzm4V5Uz5bJ0gR2uEYj0hdALtI49hWcelM22g7EhPAMEcga7las2StdJMmLCcMemzZ12URKIY+EH+ncaySRWzeL+fx+zc91PTN21eEBdsJFqiyioXZqKhdvscgK+usMM7ixi8y2TUHR9YZBZxghEmWxFIHJBiT0AnQwqLlwJZvMdlNX2Gys59el57QKzNLxGdyZTfYRwDFXmIp8jwBC0KLNCBBaAXgGhOLhtn5+0qa6gCL71RA93oOSUe17YfytCJBWE8sPabIszxd69/cCYtJlEmAPXBW0XaSa2WpTG6scFDyYpLxHeGswjD4csQRR/jBDb+zb4r4F8UrdzIjI7YV8IMJM7kyybbb0T5EtkgIWNHaLQ+3H4jDlgj1RsRLnwSXjgJYrwQIAkato5+hNZIDtPfb4fitwJyRXjB20VmwDhB8ww036HYDErRGHat1xgJWHP0xzG+WVf0pp5yieg5+eKNl1YuPNJHfCyALSaAPxhi76Bnx22bsou9RzU1SblWtOeX+KNuN3fvVyJJeWnAgFgv75CNLg9u+28zY4RNi3e8ok52zc3VwUF5k6Y3VY3b9PczggmOjfBa8PTIlLIx20jmpM1KUGbJCH9z2f5UeqcFW3FgkDwObv1ZpkV1fvquRmg6yLfDI72XX4vHWkA3wl9alrmPaDCcWD5Esk+eJJ56o++/tAAe2hkwuxx57rE5sTHCuo1xWRL/+9a91de2GNfpMPmwtoCToT5wwDRwSjXafV0+qN0yfLYTXvva1uqq09bFxqS/KnYiVWZUFl44CHP/zndU9YNusnQ4dA8YTY9jtT5gmipPo+TTq7BhGp8Ifw/x2WM1/8IMfVHDihzdaVtr4tAelS8pFKub/hqkHVhdR3nTp4Oc/pQFCQcwCY0I5o3oHftMT3gEH8lGlgaedbAYXniQrZvluQlqFtoTs1EukC2xPzHjahwwf70EUnp45Vsu0g/5Ck+ycXczgDqea/s1Fc50va07A8c2Fge1OFrC0aTo6SN9hwZGPZ013h6idlT3W0Vyxf7voMjQ0ZN7ylrdUTKaUxwTDhIhS1kQcIlBW6Elgh0kNDe/3v//9XTtWCA0ACSiV+ZMs7abe7Oli7TG4dBSwlgTd2AAEFEZboUvj5pv0jGIg0gr6k3K5+G1xhBCjQo06pGkYQvLHMHlyHBP7A0guOvGbdetOeZR73HHHqa4B9bGOutJ+bI1whLeam7oAQTTpR5d/3xhdeaZopqwW+2R7YHA7YeRbH61KidWI1ow/wGBg2+MFJJwo29Nija2RlWwzBbYijdSRDygNCE36N2GvKgUdU5Q7IFsU/Zv/P4nJCjFaJVZPlhHtnrViG+GG6lGmQQg/ZpjV8ccf35FJ1JKUVQjHB93JhTAmHyZ6QEKzjpUXylSADH/ypL2sfAAHiGe76TgpQj0WioIZ9XKdpQNSEPaeg6tPAfrdd6xi2cLxmawfrxXvjGcUBO1evVVQRdSOzYBGHOPhR2JEDOlD0hhmGxDjWpx66YZjG4VtG+oBEHIdIJ8jkuheVHNTVgeBzxDnH7lCIH4KpgYj7BOrXCI+H5BvJLRC+zyJ4Jn+DcyAbDUU5KQDe/ERcxQG2JMuYtwDW71JtgZeIzVMQce07RDdhIGtj5GvJf5cdQxkVqidUoIL2K5QMFEnbu2cJmUokycXou5O7MG7ROII1gte8AIDA/QnQJT3WDkj0WjGcV6cY1d+vpZZHH300Xp0q5m8W52G0xPHiILkJz/5Se0Ll5Ex0XI8kr1eTkAEV5sCrKp9xxjgaB7Kn0nhfvyJvLNNh9lwTlO4eiUwUI7NNuKw28EYdvMhPXkBQNCbaUanoZE61IuLLs073vEO1bHwlY5Ji04GukQcmfRdC2d9P+vuvo89+jsxY/xwOoAgmu9Z+eTw4IJjZGnUeu1ZlxLYC0C/ISuKjz0tRRDQpNstC04QmlT+oN02NfOcXV8+4T3/ucL5y1Ftcl7yXYg18vltsTg5HR2rdywYvv71r69gpu2mBxMf4nUmcBi36whjP9lfmbhxqj2TFzoM1aQHKE8xacF8e8HRfo5XcnrEXwFDBxQWMd3r06gX6t5rdWAs+3SCvjBbjFa129FfbNUdLQCU1bW93va2t+nnzRspn5MLiOjZ83cdvwnK4CNfveAAuEgD/d8q9QbYYiQsyU1JgMCHf/KPXC7gIMVqE0Y4uLmI/0X0L+L0TjhORAxs8y6RWggYkfJ7zwkjkL/+zV9v+ubs2J7qZeSDKxu/1BRVwlPOeCoKlH4sjj5izOhjFUHTwQMxJnvx3dKU5zgUyl3+pM5Ei0GhZhT02O+97LLLKrqPMsgX3QdEwb3kMIoEM0Fsm0QLpAgY3QmuNgUwie07+hza8e2NTmzVIAGqdvl1q/aOtIMPIvkOJozUgOOaPnDw43bqnTELwOV4pbtdCA1oB79Ff0xTt6kJEIaXiQG/26R1aQCCKOFteojpn/+cTvWVltMvEos+yuxFgCCTdEYMQfVvwfnuFDRsknJ92JbAoFAdfADQw8ZEYWz6AQR+tPyIsRrYrcmGPVoUyNyJhS5n1cek3ui+LWmtDXlfQkAZ2KNvldlbymql45w++9e+LgJ9w5YJ1hiDq00BxPickvHHEyABcTea9dgl6HXH8VyUbP3fJWMDmwud3g6sRy/ozikRXwJG/ZEgsOXiuykJEPKr/y0rTo7F1bF7IMwZC3z9W4jeAeaTO+jQR+jf4vXxFkg9DtnBilEUCpsb7CWnF57e1oKzM4dEHX4jKaOeFEWGKVYYc0+1tT69mjmov5t721igQ2HQF09CL1Z7SRNLPVpitY6PxwB+XMfketBBB+nRMNe/V57ZzwWs+bSgHZzt58uPwdWmAEqnmD72QRaAc8WKFeaLX/yifvMDOxx+nNo5dzYUS5sAZICNdQB6GO4hhxxSZmfBhnfzjm4HY5ex6koLoDvbJEnbO+Mt62bNW1x24clbhQBp9rYFIAgTzM7bp8U1SJcdhph0W0MGVa+57PznC3gZNyTSlvqJMaq+mdharwcQJAr9WZx+WuIwIrSruyluZ0JBvO6v+BgT1K/R1R5pMJbjOyYttL3RuHYnXT9et9+pH6DJnWSpE3XmVEcvM7Vu047y+aAWhnygl09DmBVGh770pS+Z008/XY/hwYgBDj4o62ZbqDcKun6d8Kd97Pn3okOywVFSl+78vvkN//vf/66ocrlmRUXwZPQoijlfMcRRvjBJboh8VKd/3n5y7LA9lruSCx337Zu1QGwt7Gz4ymSq0xbjSdv4JBrz2G5QGxBtLIas+2T4DWwa4YM6wh6i8yGs6eZgNqzeObfdTYcOgg8QmFiYIDnN0Ihjz/POO++sULgkLzS/+XpfL7udd95ZJRyImF3xMs8wNyQq3dZc72X6UTdOvrB/jyTJtWhIGHRkZf6rX/1Kv4eB7g3bOnx9lN+C/cgWYxJrjG4fkL4TDjE9CroAGtfxe6W+1LMXHfofQ0NDqpjognB+2ygr+m7qAQTZNuBbCKKC4re14r0oExzmf7vmZIXeN3tn+bTxlSlq27la9mVnqGnp9pco9B+YY9LIeqK69J6kpd00AunDbNwfc7vLTMq/1tEzdzWSlNb346gVNhT8yZVJCv0DGEAvOxgTthEQybrMCcDEUb0HHnggAIQ6Hcjx2fe+971qXhug5eui2PGOSWBOuvA5Y+jOCQikWTBgJGuMFVbsHNFj+4c4rJDbDaj5Pgr97I9hQC5tY/usVx10Q3fCdbQDI1H8Bi3tCZ9yAKGYHxHjSKLMVhcfoPwlH9Th40tddH2z5RsPXSy/omgBWGoHQkwjd8QJSILt9xQNOtLwdIXwg23Hh2vSlT4eK0lzfzy0sScmfUSaMFTXMbnCeP1J143TC89MoKxm6RvX4Y8eAgyt16Ugbr279cwnuzEFzHYCYAv6ucyJetmxwMqco6R8r4OVLv5ID7BpACAARHMBIAANFjxYBdtWg2y2POxH1Fz6AXRQVj3zzDPLxPhunG4+85tjfLrAlvpAd9qEdI/tM+umHECQDy+IKDqFyFNWZhk539+HVcMuuj5MDveaE6NRGfn4VEdcGkNWHalI7xbiT5rdqCkTi8/Qm60HH7RBROu3C0kEq6/J4FjB+vWn3my30L7g6lMA0IltD1b7fM+CPX2AI8zfp60df64/zIz4MDy2rIhDWhgceQIW2LIaGhpS4An4BNghgZjoWGYLxP0ipG0tjJfV+a233mq9eu7O78wCL7dyHD3mRNLUBgiqzAayL1+duISwz0X5gFORTzZ301X7QmTX6iTreaVJp/RX6/dT10gRCm4LBdijZ0Xom59l8melNxkcTMZfhVFvJl+2GYJLRwGkAIcffrgaFEIZkSOO6CVYkAWNXVDg5moBgevHM6ABZoekCsU7mCFghNNAKPtao0EYMaqWt5+n/27HcFJ6X7Lkp+3Fd9qB9Au6uW7qSRD6RGlEkGQqB5goVNoFT5W2RZF0S6RFeYVsAgUmAwUAB0mTKJOU+wngXm4L4CZpFYqff868l9vRK3VDIoMuwZ577qmfEr/66qv1C5+I61nVMmasZIFxkkR7ty2E2ziANo7jInFgmwIbHH/4wx/MK17xCnP00Uc3JbWiPmyJJQEEtx6T6ZnfJO1y3RQECGJ4J4N4vI5CGxiiIPoK+e4qkxTHxEJgcIEC04wCdvJ2m81EngQc3Di98kxdkxz+SW1Lihv8yimAIux2222nJ0Qw6IMYH8U5RPbYRECZ0eqvwOxxMGgLGGoxawsY6B9WyZxA4ANLHEtFD2L//fcvr0ydN5tfUjTKqDY+kuL3gp/93flbD1MOIGREAz8jCnbFtXfX2WWQM7j5UbG/c6/JdkgfL2kgFNfeI4OpTlWTEga/QIFJSgEYAROsz0yZpBBzTgbHqpb6+hMqda914mMytK3bdUQ6g+4AF8fynve856lCIEqBnH7BqA8mvrkvXbpUlesIs31C/a20IQmsWSBB/GuuuUbTf+pTn1L7G2nbTh1tPn4apGAoK04mkIA0hBMg/rbflAMIWE/sm7mNmN75h99vFe/sRBSfxDTqURVhHfGQ7Y38U7fLZNmR0kIhgQI9QQE0z/1jbVQMhssRyMngEFUzqfrtgCEx0QbXGgrAsDi+yAXDRQSO9IALMIm+ATofSBY4dojEgW0JgANgAkVCwEKSvggMnj68/fbbzamnnqpKjWlPn3ByAr0GXySPkuob3/jGhsBGayg1sVz47XFaytcBmoIAQVbjs3dMtyqXH3PuiRvMYF6OXGXHj3ZMjNTpUxdGlss3I/4jFS43tpE+hxAzUGDyUQDtchirP7kykTOxTwaHeJpJ1XUwMBiaP8m6cRp99mnUaPpWxO8VnQrAF+OGC5BpHf0AEEDPAMCAZIDjkGwj3HDDDWpsCYkD6X2gYCUMHJ3ExPM3vvGNMi1+W4Z/B7AAEKCNzYM49BfjG/2GySRBoO60YxpIEMS4w9xnmjGUFeudsOcUw1P/MYUnRdOVTw932OVXXmWKIytkIy2IEDpM+lBcFynAGXWOobHH7IroWdFxXI1J1p/Iu1jdiqJZdXJu3607kWAIHBFDNN6IqyaqJo9OfNmwXl3tfr8fD4biMkc/vFPv0I9tHa7586Nj62xNoMfw8pe/3Cxbtsz88Y9/1A9BsS0BY3cdbSAPPt3MhZXHeg6AwKkIX+uffChjsijb1mtnp86y1atHS8MzGzxTzCfPjfBBzZyjrwSOLf9xzVjtCCzm15mx5RcKbEt3JLMddQh5Bgp0gwJM4mit+ytwGO6SJUtUVNyNeqUtE2DjW1EkLQABi360rREHw0oCCTCuXjgySR381TDvdjXfSFs7FReAiZRhaGhIdRje+c53mvPOO89gnClJIgKtkT786Ec/SvX5cgAuNjt8CQ9jGIXKyaJLU68/piRA4CuBmbm7yC+2/MhGIjFE0pB7+JdymAFdhM653KO/N4WV14Xthc6RvMGS0FJP1lRvMKMQ3aMAq6tqX/Njb//mm2/2UvTWK2frEWH7TB3Ggx1+9qcbcYh1q33+mL11nzk3kvdE4wLi6BNfUkCdqPdkWCnDtLGuyIeKPv/5zxs+2Z30/RAAz9///nc9LVGPbsTlmxw+yAWYILEAQE4FNyUBgsnKBzw2elnK+V1OM4w8aEaWniGnGqKjM+3u2MLIw2Zsydli8RGN7bC90G56l+WfSt9D+kQmwCLHYINrOQVgNhir8RksBcFkL7vssq4yxXoNRgydZEWPdM0Y34HRInnwgQD0ASA08zntem1IG86qmv37pC0fVtGI2SeLg6nz0aePfexj+s0Pf/UPvZEOpQWo++67bwVdGNvoQFx55ZWThSw16zk1AYI0uX+zV+lxR5nlaxJAA8Xcb+Hh35ixB75XP+5EYxTHBBycafJP/E2wwZQl/0Sp1L70KU1ICz4wxdFgMrddHQFAgCmyn+86JvGrrrrKLO1RZUXM+l5xxRVV9Q9e+MIXus1J9YzeAoptPi1Y+aKJz4q0W46TAVw+mKOu9N9kAgiWhrvttpuaePbpTTh+nGpI4wCDKKT6+QAS+FKlr5+QJs9eizNlOVR2zjNMduMXydmp8gkouQNEF6Gwxozd/UUz9tDPk6O0wlfAyui9XzNj9wNEqFeQHrSCrI3kkcnKt9BTJJDfuCmu/m+KmCFKMxTgq40cKfMnV5giDOmnP/1pM9m2PQ2fIEZPwl9RI/lA5Lzrrrs2XAfajIEgX1wNo4HJ8I2Cbrkbb7xRbRD4AAFpB33o06Fb9WykXOh9yCGHqKJsEs3TAjLMNqMI6Y9haPKvf/1LTUY3Uq9uxvXpYOsyJY85auNkpTiw4H9MbsVlAhKGhRfXY8YiRRi+z4ze9VGJP2YGtnyDpVFL7nxAamzZN8zoPV8Q1QhstU9ZbNYSerUrk74Zm6XLWsZLblX3jsCmq+TkjcXe9atf/WqVFvitgDGiLPa6173OLFy40A/u2jui9vPPP18ZOUzGdTBMjrYhdm/G7b777hX7/ORDvn/+85/N2972tgqpRTPlNJIGpoH2PwwQyY7rCEtrM8BNh4ljGLBLP/Li5Ae6AZ1yjCtMOwNGXQcQYksHujMOazmUS1/1qleZ3//+92XRSIeSIh+gQqLUK3oaP/vZzwyAz+9LwC2ACR0N301dgCAt7Z//fNO/6SFyWuBiMTVQPsB9Qui7dGxh7SIBCR8xxXVLTf+CY+S7RRP/eExh3RKRHJxncssvErH1Q1JUAAeJ9O+AZ2bmAhkLDHvkCDUmANFVKMgRbhaMHAAAHNZJREFU2LwokvZv8tIO1Gz6FcGk9OUvf1m3E9yVKM+Y1f3a175mTj/99DJm0i0qwTC+/e1vq4a6P8HCQDm6edhhh9VlKtXqz0oU5UZ0G9zVOmX99a9/VeM/KHZ20iEpufbaaysYCgwdpUrq3Kj7+c9/rjombn+jC7DLLrvoCQPXv9G8G4nPkUhOOWDPwnfUJw1AIN1LX/pSlaQwXt26028Au0svvVS3M/wyOv3O8WF+S/52EX0JqMW4U5Kb2pxKjB8NLDxJLCtuLvwg3VYDRCoM32tGl37JjNz+Djnh8CtZ8a9Ool1dv8LoI2b0gQvMyK0nmNx93xNw8LCkmdokr0uULkfIzN5BAIKs8uruMwh4yK01o8u+Iv3f3e91dJlkbSueVSOf+/VFtBTIKuzCCy/UCbZtFWggY/QOfvCDHySmYAUGOEDk3qzj9ANn931aABbQQ7jooouazbrpdBdffLGe1nBX+2RGHVmBN7OdAmNGj2PFihWli1MSHA3Ev1MOxki/+Q5gUO3YqR+Xd77qmTSGGb/Yjzj77LNTnYpIyrtVftTjzDPPVMNRKJ2ybWUvLJci5WD8Jbkpz63613+WGdjmHXHb63IFiceqUk42jD1qco/81ozc8UEzfNsJZvS+75j86tsEZ/A5zCr5CAgpjq2SI5M3CsA4V4DBcWZs0cdN7vGrJd2Tcd5yC65rFMiKBMGst510YbojsIVHrjSjS86SWTGcaGh1p8F43vKWtyhj9SdrK+rlWNo//9nZI8h+O2Fen/3sZ/W4n88sWW1i94AtAF+y4OdT6x1FRc7o+wCBNNDiJz/5iU7wtfJoZRgrzh//ONk+DG2GqTSjoIieBu1xL+jG5505Ytgpx2kFmKO/jQBAQGE0raMdrL4BTP4YRqKAhUZW7nwroluOrQ50Zxi71Jc2c9mtneOPP77qNsiUBwiyR2AGtz1OthpeCfRtoI8EKIguAtsD+RW/NKOLPi0M/1gzfMsxZviOk0WX4IuybfBVAQ7fkvtXzOjdnzPD//2AGb71KAEUx8n7F0zu0ctVryGSXtQQZzdQqxB1ghTgCKxsPVXDeOW5i/KqGTFj937djCw+VcbCveXB4W3CFBgaGjInnHCCTlhMzq5jQuPTvB/96EfVwqIb1qlnxOyUj+0DV4RM+dSXSfbYY49Vuw4TqRMTNjoZGJHyQQLlov9w1lln6ap0IuWkScuK85xzzklUxqS9iOaxNugz1zR5o7fAVorf17QZEMQWSyfc3/72NzVC5QM+2rf99ts3VAXAwdvf/nZN47cLhgxzPuOMMzrSd37FoSl9iU6E318AvaOOOqqmLsnUBwhCsczg5mZwx0+avg32EpCQYuVYojJMnRMOo7I98IBIEG4SsPBr2S74jhm552wzuvh0AQ6fEebxeTOy5Esm98D5InW4Qr6vcKtIEmQ7QVepUR6lLMNDlykg9tzlCKzpnyX1KGdIyRWT/s+tFAVT6XORCCEZwqhWcXRlyvTJuQbfiAJM0G94wxt0L7cac7juuuv0k7ww6U46JAcf+tCHEhUpqQfGdvjSIJPsRKQHtk2I7F/ykpdUrEQJh07sZ7Ma9JmQTd+q+3e/+12DroDPPMmfVTLSg2b0D0iPKJutGJiT66DfX/7yFz0e6Pq34xlmiRKsD8SgKzYp9txzz4aKhU5vetObVMnPN8AEU8ZcNjQFJHTq6CNtYVvqM5/5TOI2Eb+1/fbbT8Gtb3rabfyUVlJ0G5qds5uZsZOs8m97p3x/YZH84hppOkxenPCTopF9q3y0d+Wzl/H3OH6UKvzvMQpk5z3bZOftZ/KP/VnktymUVwGJ+VW6VVRYfbsZm/V9/WKoGdhUTHrPEXMWCXnIkdb+rY402bm79Vjre6862LWHESMt8G3lM8Ey2aEs98EPftC8973vVfv67W4F2vus2PnYD4zEX33BKFFM/L//+z/dh25FfWBOSCPQd2Cv2GXQlI8fq0FW4ICSdrgLLrjAfOlLX6oon7JYXbMVwmoZXYJmHHXntALHAF1QZdvHB5N23HFHVVpsJv80aWhjkvIl/Tw0NNQwQKBMdBE+/OEPq6QLnQpX2oQUgS2Gb37zmyq1OOmkk9RMc5q6NhMHEAIg4cNTSJ7ccUR+gDPsN5xyyil1zYJPCwmCElm00hEtz9z5LDHDLNrADUkS3G6yEoFadzd+rWeBFIVyJF0rdghrEQVESXFgm+MFHMwUxDcO62rnLv0tOiYFkQwVnrxFJEWXm/yDPzY5sWkxtuxbCde3TXHtPbWzDKElCrAixcId4mt/ZQfzwI896o985CPmc5/7XKL2eSmzCTyg5Y1C18knn2yuv/76RHBAXWCQMAQMPvngYQLFm3322Uf3tP0VNnky0WPimfYDFFq5GsX6H8DgtNNOU6VIn6lQPqDota99rdl///15bcpBK/KAofr9DFPFSBGMq13SIlbVKA6ygvb7DZq/8pWvbPprnKzIGTesyP22ARJWrVqleh0nnnii+e1vf5soKWqKqE4irEACtmkj4IByXQfIo28BKS94wQsqaODG5bmRZbSfdvK9i22E/o1eZGbtfK4ZXiR7yitv4Fcn7YDZd9gBDLLriTGn/eUo3VVSeAqLjx2u4lQubmCTl5vcZq+Qo6c/k35IkAAkNt4ZJ7J9VNQtJLGxUeEEdKCwKlYzg0tHAVaThx56qJoWRiEQZuQyKTuZ33333earX/2qruxhNBwza0SprFptWPUhNbjkkkv0rLg1b2zLtemY+Jl0mWCx08Cqv5UO4MGHhZBc3HLLLRVfHoQmgBgAAp8zRpLQjHlnW2cYBsDr/PPP1y8ZorznMxXiIjpHwRDmhhRhIg4JAcqpADG3j22ebCm9733vM//7v/+rtiVaYUeAUxNIDlhZc1rCbyPjjY8vHXnkkRVhtl717owFtss4Okn/QFu3HJ7R72ArBd0WjkEefvjhul0z0XGEUilbUFw8s63hlk3dqQ/jF6XEo48+OpUUaHoBBKgkq8bsRi8wMwfOFe30M0zuoV8I5WQi7+sUKYR5SCdlZm1hBhe+32Tm7CSi7j8KRilHelS10jkMqjIw+DRCgf71zeB2HzZ5kQYU1yxuov/T9EWaOI1UemrHRfzMxMXkBvOAKbmiWlrPpAfzZpJlS+IXv/iF7v0+97nP1f3tRjTrEfsymWJn4JprrtHVK0cKWUn6kytlM7lSHxj4cccdZ+bNm4d3yx179EhT3vWud+lRQFcUT2HUDa1/DN+w0j7wwAMVKKEAmLZOAAHSYrjoKjFtvXjx4kSmQnkwT4wKnXrqqVWPwxEvrWOFfcwxx+j3CthqcJkjgAw633TTTVre1VdfrcARENRI39q6wKxhxL/+9a8VCCUBILawKBfGCXiZiEPJlH5jbH3ve9/TtrggyLZvqZgS/+EPf6jjmLZhpAjdh2233baMHtXqAo34TgenJNguAVDygSjKpT3++AUcMK6POOIIBV/0ZxrXKa6Ypi6di5MZNFlRWJy542lmbIN95Kz7t0QvQb6+1ScTeqqP+TRTVbYT5BSFAJH+zQ4xg9ucYPrmP1cMM90rmaUUc3cMxDTTvsmXJrv+M80MGQMj/z3RFIcf0r6ZfK2YWjVm4oL5YogHpS4+NewrUTH5MeExQbLyh5kgOl4o2uQwVyZZRNjkRT4wdSZHlNM42oaYHl0HpBGs5HhnYrXAwJ9coTBghe2P97znPXqksRVSi2o9R/kHHXSQ+fjHP67idrYSkoASYnJE8jAbPiCF9j1KgJhtpv18K4HVNwwD0AVzpK0Y9QEY0X5oiG4DLqnd0ARDOgAWFChdZlet/mn8h4aGFAAgJWB174IgK7WBuaOFD3jDSBQACCkG/czXGQEW1If4tBEgA61IR9ugza233qrgh3FCuN9G0tG3HFVslbIptEfMT/0wrkW5bv/Z9iFNgKljWRLp1VZbbaVjlzFMHugJAJrd8cvvwY5f+p1tBMAiYxvQQPts/rYf8McBvtPoHdh03KcnQFAKCCHlPPzA1v8jCmt7i7XFn+hnn5VREN7Xoq0HGYAKDGQgc4piYMs365HLvlnbShkinizcIYWlAwiZvuYUg7S54V8lBTL9omf4ctkN+Jya2C6uu1+2G6bxT6KSQl3xQWmRyRoGj6IgonQmW3/iYzIEKMD4mDgXLVqkDJG4iMEBB4ALy0BgBEykMESYK0wTBmhXXD7zoPGEEZdJG7E3RxGZuNvt2GpA/ExdOUdPG32gZOlBHCQAMAxWk6SFqXO3jMkCJBgo7bZtpx02H79N0IsVMcwO0Tn0bJWD1gcccICCIMAHwC2pfdQTQAMjZOsBkAbwgXHyDAAiL5gwdECXArAHvWgrTNgyTr9/LTh42ctepvokrexXbGOgUEueX/nKV5SJMy5dZ+lOHRmXMH4ADfEATNCbZ+ptxyFxaSt0oX8Y/zjy8tuHP3GgFYqlSEj4fkQjbtrPhpmB+QIQ9jd9s+TDI5scKrYLLpPrT6JgtlgYx5gQXsiJ+D96qENbYfTK66XTCvKAQGJgfdO3/t6S98tM/8Yvlq2FIfGbP55PHiuNKQHCQHtEmuOVmYZPYm1zcIv/J4cZxMyt2LYoPC56Kdrn0/6n0dXBABOAQS6U1SI6B/YTy0ycdmK1FbQTI4wApgCTgOFYR3wmWOt4xs+9bJi9E4eJGKbFNxbYVth7772VKdk47b7DANmr5452P6tN6mPba8u39KD9tJ2LFTPOhtn2+223ebh3mA6MBYkEJ0f43kAz4n03z6RnC4JoD8qRSwXgwBBtnUljnwE4bC1xISEgDWFWokG7qLe93Hb69CJf8iM9eiSsqrFi2WqHpVBOpQyJtOTcc89Vg1/U19bZlkc9bDstcHXDeLbt4Y6zaWw69XT+MRZoIxKld7/73ap8idSlURdmQSgm2wqZmVub/plbmv4N9zfFhe+Ts+43mZwcgyuIVcSCaKMXc2IJS6zp0T3wD3U8xPOO+rNF0Tdb7C5srMfbsvOeI0qIB5i+9cS8rxyHU635OKm9FVi1lmVqQ7y7SDQyg+ktfHmpw2stCsgXHvs3PVSA4rN1u2ns/u8KQLwv6mjd1in1eK1cQliLKcAqGDsD2Adgr5yVGNsJMAEYZdLkaCdOvypuXPfZj8cEDDDA7bHHHqooxzcj2NtPYjR++la/Uy6rd055sOWCzgWrx2rtr1ZH22Z7T6onbQcYsCpH5P7+979fGQxltcsBfiiLTzADEgCCMLekMt22MQZwxPUdbazWTuLTvygkssLHfkFavQ2/nDTvSMEAuozj73//+6qXAMBBsmOlO24+1epu22Pvbhr3GbrQhwBs6PqOd7xDty2S6Ommq/acABDgVvaqlqxeeLV0rj954Ow9euvuf5EU9M8VZi4MY8YWsuJ/kQCDtaY48qBY0btbrgfk+WHxk68x5tdJVWWQij6DphnYWHYMNpdti20FEAxJHvMFd8iWAEfpRJRdzRXWiu5DPRKIRrzmN7hhtWxS+tt+q1WgjZMyywlHs3Wx9wln2FwG0keZGVuZGaI4OrDpYWZsxS9ky+lS+WCTbAHl5aSCxQgy+Uinxu/W0y+yubYwQdvL5ui/W/9O3209uFtn/ex7O+4wBcTcrGJRRPzd736n32jA/DKMstpE20hdaIddccEckRTAlDlVga4Bft10TO7swQMQOIbHeXqU0mg/EhV/RdpoXS3TpJ0cfUMcfZDoQHQKFNE+vmbJx7nQwmffnhMc1Iv2ucCg0bYRn/4FFMA8WUWzTYRpbFbXrdw2qVY32sCWAydA2M7AhDVKkwAF3ETb6LYPQMLJHvQNALgAsHqgolq98fc4l0x4GTnylZG9kprKeuzPl++n1CokMYz8MTBDebWcKg7KhNxph36AXJn+eSJd2Mz0zd1VRpocTdTja6DW8Ykyo1sQ0h6AgL1KHKVGxSWv/CqxDleNz5SSFqRLNhFSbVLyaeohbd8CejrloFeqccAYqEuoiddawGHfBmJUa/bTzKDop+TFKmZ+1T/E9sG/I7PZo4/LEFit1jV1PCSWyNhgjKQft/yImSi53AmRiS1ppZFYbBs9YUK2frYYJibqNpEJyOZV7w7zYpJFCxsmiY0CwAImc1HyYtWEc0W4SfWizjiYDxcOsTaKjfvuu68aYQKIAEo6wTy0Ain+MSZYFbLdgR0CtPsx4QtQYO+acUIc2x9JbacY2s+F+BmGCXNCIY4z/DBOAALAAJp00tFv7NezouebFCjtwUSRGKGER1810j7bv6ShH5FCHSSgB9DHSQX25ScKrBqlD2VyUoHtjLe+9a0qLUEyxkkE9CboDzt+6b+kPvTHL3H4bQCwDjjgAG3fTjvtpO2jbyfqMlLgOKeTc9v5J+XDKAVWx3UmY2GeWdlbrw0kqlevKHbtC2uXyBxaZxIVovXJUcDMjMb3T6qX3hshhXX3mTXXP9uYEdkvrHXMUY5hZkWHYb19LqvfL9Wa1nDfyqdcYd5tdoU1d8kJguXpxoGcOijT32hz3TT7ojAekSBgbhupEV92LBbWym9EwKLhqubkqNGcnVODOpSPWDUxcbuOiY69zEbtw7t5tOIZJTE0/v1JlQkK8TCTXycde7UodnEskQmW79yjzMjpBBgK4XbVyBRHPWEWTJowPxQhUdhiMkViwOeGWV2i3Nhp5tgM3WgfSnn0C8ZxsGWAkiZgCWZD2xk7MB2cZa60n74CEMGoMMy01157KS16qe38HmgfCoqABC6rrIieCe3jt0LfctE+xiYACd0GfjO0EWDAMUIkMOhR0EZ/DDdD/4mmoW9sG9EtAehy7NSeLGFs2z607WMM038AAiRbCxdGX9QE2DKOAXa0r5ULinKAQKtlVeuujmsSYkIMRAZuMRq8NcsgUKUZdQCLnwmr89X/kTIAO7VAiOAjOR2QnbOLlNNgGX6ZDb6P3vddM3Lb2+P21UgsypIDO3xYj2XWiFU/qGN9W78q4zHaPA7GC2rRE/UFU4/j6qoZNzhufXBg82Xy4+qmg9FYZuPXgwmXyasbjjoxkSJu546CHopsgASemYSZjKkjjAORK2JYJlMYpZ1wuXebxs3Qj/ZbxTbugAMUNLksIyVfpD/odNB2JBEwS4CQvXq17fQd7bKXVVSkfTBR/GGgtI/+RfJD++hbmCX+MFT6t1cdv3vGL1Iw2oTFRcYvbQUk2fFLOxi3tI92WkBHH9K+dvwGKwFCr1Kx0XoJM1z3rzeKlcJrBQDUWAkz2YtFw1l7/VIUC3dutJSm4xdlNbruxpdF9asJtKR+8jfrWT9XRbqmCwwJAwWmAQXsipJJFeZp35k8uWCEFtC0Y0LtNolpr227bT91sm1329/tujZTvt8+Nw/aSN/Sxl4FPG59qz3Tb1z0Y7fHbw3OWa36k8RfVm99s58hpnQvEQAAeqy24pOVj4iLc8u+YbK7nNOxxo099DOTf1y+f14THFBtUVCcuZUYdpLtnOACBQIFalIAJmGZYc2IUzSQtrdSxNxrZJrq7YPeFuD0Qj92V27Z5tHXv/HBsjuBcQ+2MhCBJl14Z83ogz+SY41XyUv7XWHdUjN2z+eE+de31V8Uewr98w+ckjoY7ad0KCFQIFAgUCBQoFkKlEkQ2MND2Yd9O5DaZHLs46CI4lqKys7bSzTSnykr9euBZdWbQ1vHHjejd37I9O1xkRxT3K563AmGFHOrzcgdp0TH53SPulaGIvWQ7ZHsFq+RSOX1R2mHParJLEqr1fIQFigQKBAoECjQGQqwlQEvQWEVPR3rygACihJYLeNrYezlTCaHsgp20l2AgPJh/1ZvEYAg1vHqOWHW+VVytvq2E8zMXb4m2xNPq5ei4fBi7ikzcucpcr7+VyK1KGf4iZnJ1kd2/T3FeNMBFcHnn3++am/3ghiqonLBI1AgUCBQIFBg0lAAgICiIxYfqwIEIqFFyTXZVqZWi9nvkYHNXmvGlpxrCmsW6WrcDy97F0lCfuXVZt0tR5gZO35OPg39wrLgibwU1slZ7bs+asYelM8L6xn5dLn1L3ibHJUbR3Q2Fe1FS7mXtXNtXcM9UCBQIFAgUKB3KQDv58QHipGuK5MgEGC3FuzdjdzLz9Xqm5mxqRkYOtGM3P7ulNUXm95P3GiGbzlSPqwk1zbHiiBiYcq0ldGKcoY+9/AvzejSs01BjO7UPjvvpMf2wQbPMoPycadId8IJix9pc7V2V8YOPoECgQKBAoECgQLpKVABENInnSwxxULdlkeYHKcG5NsKarWvXtWF8WJeeXTpl01uxW/l88yvjL7AOHf3WOmxXgaiFjl8vyg9Xm3yD/1UtjiuVQM71Rh9ZW6iVCmGqAa2O0WkBxM1r1yZe/AJFAgUCBQIFAgUqEeBaQAQhAQDG5jBHT9rhm8+zBRHsVqYptmiuFgclq2J283oknvM2AMXiPLi9qoTkBF7CX0ztoyYNyaZ5ZQEdg2KoyvECKVYiBRrlIUnb5HkywQY2K81NqD0KWKegW2ONgMCTNKDinpdHcIDBQIFAgUCBQIF0lOgglNykgGFv8mm/IYVKn//xCVD/7y9Ra/g02b49hOF8Ys52zRKgppBBBSKI8tNfvQhk3/ib5JWviSHbQVRgtR81MSC5AlIwARvcSQ+wtgAKLCVFauJ2fn7mcHtPy75V/9IDKc2aDN7R8EFCgQKBAoECgQKNEsB+Ii93DzKAAJKCgcffPCkPD4HsOEjHFWdfKhoQLYa+P7B6N2nCQMXMX5qkECuAAWYsdjkF/v82CdQswrRvzjMBQTuc9ValQeI3kHf7O3NjJ3PFuyxdXmY93bggQeqff7JBuS8ZoTXQIFAgUCBQIEuUwBwwMlFTDm7rszUMpE4wYCZx8nmqDu2qgE5NV3uSTNy9+lm9J4zJBogoUeOcwo4yMzazsza/Vsmu+ELpF5l2K2iSfRTLYlJRYLgESgQKBAoECgQKFCDAnzfwT3BWAYQaqSbWkECEkbv/YYAhc/IoYIn0ykuto0CIonI58Sg0x5if+Fck523n4CD3v2wSNvIEDIOFAgUCBQIFOgpCkxPgEAX5J8yuUcuMyOLPi0KhXL8EEuLnZYmiNRAzimKMuJrzOAOn5DPAz+9ruSgp0ZPqEygQKBAoECgwJSlwPQFCHRpYcQU1i6V44znmtyDF4pqweOdAQooSYoOQ2a9ITO48CQzsNVb4uOMKawrTtmhGBoWKBAoECgQKNBLFJjeAEF7QkT8uVXy90+Tu+87JvfoZXIIYaWs5CVQPxPdhLJhYg+LvkNBrFSh27je1qZ/8zeaga2PkC9Nby9fm5ydmCJ4BgoECgQKBAoECnSLAgEgWMrLlxWLoo9QWH27GVvxG5N/9I/yQaX/ClMfVqaugIEtCNkSiJy92wzsXRAAjhMP8qlm/cq0RM1k55q+ubua7KZidGmTQwQTLDSmf65EDFIDpVf4FygQKBAoECjQUxQIAMHvDsT/+TXyJeYnTV5MI+dX/d0UVt0sxyPvEcNHy4XnrxWmL7oDHJMUBw6wTrEDRydFyZDPTGdmbh0ZV9pgb7FtsK8AhF3Ef45IDMR+gumR0xO28uEeKBAoECgQKBAo4FAgAASHGBWPYu/A5EcECwxHFhHHHhWBgoCEkUdMQZ5VuiB6DIoS+gAFcwQbzDeZGZuLjaMtxYLjxvI+V8wtiMEjLC6G0wkVJA4egQKBAoECgQK9SYEAEFL3C1sGIjVg28BgLZHnSIogD+LHPgLbBUgQxIaBbkfwXm0rQoKCCxQIFAgUCBQIFOhRCgSA0KMdE6oVKBAoECgQKBAo0E0KsMQNLlAgUCBQIFAgUCBQIFCgjAIBIJSRI7wECgQKBAoECgQKBApAgQAQwjgIFAgUCBQIFAgUCBSooMD/B1LjcJWNgS3AAAAAAElFTkSuQmCC';



// Run this first: pick "setup" in the toolbar dropdown and click Run.
function setup() { setup_(); }

var TZ = 'Asia/Kolkata';
var DEFAULT_MODEL = 'claude-sonnet-5-5';
var DEFAULT_IDS = {
  OPS_ID: '132FABnpWkeeNpBw1iKZ3GIFXw2wEk0Uprf-tH3f53B0',
  FIN_ID: '1GA0Pr3swgpMlVnFLUOxtWpR3i1QQrKp7GK455dYqy0s',
  BACKUP_FOLDER_ID: '1F2pp__pqsULJPlsVftRW476kkL8y4hgF'
};

// Admin sees and changes everything. A Salesperson works only on their own clients, and their changes wait
// for an Admin's approval. A Telecaller books meetings and sees the meeting calendar, nothing else. The Service Team sees all tasks (no money) and marks work delivered.
var ROLES = { ADMIN: 'Admin', SALES: 'Salesperson', TELE: 'Telecaller', SERVICE: 'Service Team' };
var GRACE_DAYS_DEFAULT = 7;   // days after the due date before an unpaid fee is Overdue
var ANCHOR_MONTHLY_INR = 10000; // monthly value at or above this makes a client an Anchor

/* ---------- small helpers ---------- */

function props_() { return PropertiesService.getScriptProperties(); }
function prop_(k) { return props_().getProperty(k) || DEFAULT_IDS[k] || ''; }
function today_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }
function nowIso_() { return Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm:ssXXX"); }
function addDays_(iso, n) {
  var d = new Date(iso + 'T12:00:00+05:30');
  d.setDate(d.getDate() + n);
  return Utilities.formatDate(d, TZ, 'yyyy-MM-dd');
}
function addMonths_(iso, n) { // same day n months later, clamped to the month's last day
  var y = Number(iso.slice(0, 4)), m = Number(iso.slice(5, 7)) - 1 + n, d = Number(iso.slice(8, 10));
  y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
  var last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return y + '-' + ('0' + (m + 1)).slice(-2) + '-' + ('0' + Math.min(d, last)).slice(-2);
}
function monthAdd_(ym, n) { return addMonths_(ym + '-01', n).slice(0, 7); }
function daysBetween_(a, b) { // b - a in days
  return Math.round((new Date(b + 'T12:00:00+05:30') - new Date(a + 'T12:00:00+05:30')) / 864e5);
}
function sha256_(s) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}
function fail_(code, message) { var e = new Error(message); e.code = code; throw e; }
function inr_(n) { return '\u20b9' + Number(n || 0).toLocaleString('en-IN'); }

/* ---------- schema ---------- */

function tableSpec_(table) {
  var books = SCHEMA.books;
  for (var book in books) {
    if (books[book][table]) return { book: book, table: table, spec: books[book][table] };
  }
  fail_('unknown_table', 'No table called "' + table + '". Tables: ' + allTables_().join(', '));
}
function allTables_() {
  var out = [];
  for (var book in SCHEMA.books) for (var t in SCHEMA.books[book]) out.push(t);
  return out;
}
function isFinance_(table) { return tableSpec_(table).book === 'Finance'; }

var BOOK_CACHE_ = {}, SHEET_CACHE_ = {}, ROW_CACHE_ = {}, HEAD_OK_ = {}, LOG_LAST_ = 0;
function sheet_(table) {
  if (SHEET_CACHE_[table]) return SHEET_CACHE_[table];
  var ts = tableSpec_(table);
  var id = ts.book === 'Finance' ? prop_('FIN_ID') : prop_('OPS_ID');
  if (!BOOK_CACHE_[id]) BOOK_CACHE_[id] = SpreadsheetApp.openById(id);
  var sh = BOOK_CACHE_[id].getSheetByName(table);
  // tabs added after v2 went live make themselves; an older tab that is missing is a problem to look at
  if (!sh && ts.spec.auto) {
    sh = BOOK_CACHE_[id].insertSheet(table);
    sh.getRange(1, 1, 1, ts.spec.columns.length).setValues([ts.spec.columns.map(function (c) { return c[0]; })]);
    if (sh.setFrozenRows) sh.setFrozenRows(1);
  }
  if (!sh) fail_('missing_tab', 'Tab "' + table + '" is missing from the ' + ts.book + ' sheet');
  return SHEET_CACHE_[table] = sh;
}

function hasTab_(table) {
  if (SHEET_CACHE_[table]) return true;
  var id = isFinance_(table) ? prop_('FIN_ID') : prop_('OPS_ID');
  if (!BOOK_CACHE_[id]) BOOK_CACHE_[id] = SpreadsheetApp.openById(id);
  return !!BOOK_CACHE_[id].getSheetByName(table);
}

/* ---------- rows ---------- */

// Reads a tab as an array of objects keyed by column name. Values come back as shown text.
function readRows_(table) {
  if (ROW_CACHE_[table]) return ROW_CACHE_[table].map(function (r) { var o = {}; for (var k in r) o[k] = r[k]; return o; });
  var ts = tableSpec_(table);
  if (ts.spec.auto && !hasTab_(table)) return []; // made by the first write, which holds the lock
  var sh = sheet_(table);
  var last = sh.getLastRow();
  var cols = ts.spec.columns;
  if (last < 2) { ROW_CACHE_[table] = []; return []; }
  var vals = sh.getRange(2, 1, last - 1, cols.length).getDisplayValues();
  var rows = [];
  for (var i = 0; i < vals.length; i++) {
    if (!vals[i][0]) continue;
    var r = { _row: i + 2 };
    for (var c = 0; c < cols.length; c++) {
      var v = vals[i][c];
      if (cols[c][1] === 'number') v = v === '' ? null : Number(String(v).replace(/[^0-9.\-]/g, ''));
      r[cols[c][0]] = v;
    }
    rows.push(r);
  }
  ROW_CACHE_[table] = rows;
  return readRows_(table);
}

function clean_(r) {
  var o = {};
  for (var k in r) if (k.charAt(0) !== '_') o[k] = r[k];
  return o;
}

function nextId_(table, rows) {
  var spec = tableSpec_(table).spec;
  var max = 0;
  rows.forEach(function (r) {
    var n = parseInt(String(r[spec.id]).replace(spec.prefix, ''), 10);
    if (n > max) max = n;
  });
  // never hand out an ID again, even if its row was deleted
  var seen = Number(props_().getProperty('seq_' + table) || 0);
  if (seen > max) max = seen;
  var s = String(max + 1);
  while (s.length < spec.pad) s = '0' + s;
  return spec.prefix + s;
}

// Checks one value against its column type. Returns the cleaned value.
function checkValue_(table, col, value) {
  var typ = col[1], name = col[0];
  if (value === null || value === undefined || value === '') return '';
  if (typ === 'number') {
    var n = Number(String(value).replace(/[,\u20b9\s]/g, ''));
    if (isNaN(n)) fail_('bad_value', name + ' must be a number, got "' + value + '"');
    return n;
  }
  value = String(value).trim();
  if (typ === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(value)) fail_('bad_value', name + ' must be a date like 2026-12-20, got "' + value + '"');
  if (typ === 'time') {
    if (/^\d:\d{2}$/.test(value)) value = '0' + value;
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) fail_('bad_value', name + ' must be a 24-hour time like 15:30, got "' + value + '"');
  }
  if (typ.indexOf('list:') === 0) {
    var allowed = SCHEMA.lists[typ.slice(5)];
    var hit = allowed.filter(function (a) { return a.toLowerCase() === value.toLowerCase(); })[0];
    if (!hit) fail_('bad_value', name + ' must be one of: ' + allowed.join(', ') + '. Got "' + value + '"');
    return hit;
  }
  if (name === 'ad_account_ids') return adAccountIds_(value);
  return value;
}

// Meta ad account IDs, pasted any way ("act_123", spaces, new lines), kept as "123, 456".
function adAccountIds_(value) {
  var ids = value.split(/[\s,;]+/).filter(Boolean).map(function (x) { return x.replace(/^act[_=]/i, ''); });
  ids.forEach(function (x) { if (!/^\d{6,20}$/.test(x)) fail_('bad_value', 'ad_account_ids must be ad account IDs (digits only), got "' + x + '"'); });
  return ids.filter(function (x, i) { return ids.indexOf(x) === i; }).join(', ');
}

function checkRefs_(table, rec) {
  var spec = tableSpec_(table).spec;
  spec.columns.forEach(function (col) {
    if (col[1].indexOf('ref:') !== 0 || !rec[col[0]]) return;
    var target = col[1].slice(4);
    var tspec = tableSpec_(target).spec;
    var found = readRows_(target).some(function (r) { return r[tspec.id] === rec[col[0]]; });
    if (!found) fail_('bad_ref', col[0] + ' "' + rec[col[0]] + '" does not exist in ' + target);
  });
}

function writeRow_(table, rowNum, rec) {
  var spec = tableSpec_(table).spec;
  var sh = sheet_(table);
  var line = spec.columns.map(function (c) { return rec[c[0]] === undefined || rec[c[0]] === null ? '' : rec[c[0]]; });
  var range = sh.getRange(rowNum, 1, 1, line.length);
  // keep IDs, dates and phones as plain text so Sheets never converts them
  var formats = spec.columns.map(function (c) { return c[1] === 'number' ? '0' : '@'; });
  range.setNumberFormats([formats]);
  // v1 put dropdown rules on columns that v2 uses for other things; the app checks values itself
  if (range.clearDataValidations) range.clearDataValidations();
  range.setValues([line]);
  // columns added to the end of the schema get their heading without a new setup run
  if (!HEAD_OK_[table] && props_().getProperty('head_' + table) !== String(line.length)) {
    var headRange = sh.getRange(1, 1, 1, line.length), names = spec.columns.map(function (c) { return c[0]; }), head = headRange.getDisplayValues()[0];
    if (head[0] === names[0] && head.every(function (x, i) { return !x || x === names[i]; }) && head.join('|') !== names.join('|')) headRange.setValues([names]);
    props_().setProperty('head_' + table, String(line.length));
  }
  HEAD_OK_[table] = 1;
  cacheRow_(table, rowNum, line);
}

// Keeps the rows already read in step with a write, so the tab is not read again after every change.
// Values are stored the way the sheet shows them.
function cacheRow_(table, rowNum, line) {
  var rows = ROW_CACHE_[table];
  if (!rows) return;
  var r = { _row: rowNum };
  tableSpec_(table).spec.columns.forEach(function (c, i) {
    r[c[0]] = c[1] === 'number' ? (line[i] === '' ? null : Math.round(Number(line[i]))) : String(line[i]);
  });
  for (var i = 0; i < rows.length; i++) if (rows[i]._row === rowNum) { rows[i] = r; return; }
  rows.push(r);
}

/* ---------- change log ---------- */

function log_(actor, channel, action, table, id, before, after) {
  var sh = sheet_('Change log');
  var n = LOG_LAST_ || Math.max(sh.getLastRow(), 1);
  var logId = 'LG-' + ('00000' + n).slice(-6);
  // the Change log sits in the team-visible Operations sheet, so money records are logged without their values
  var hide = isFinance_(table);
  var line = [logId, nowIso_(), actor.member_id || '', channel || 'API', action, table, id,
    before ? (hide ? '(private)' : JSON.stringify(before)) : '', after ? (hide ? '(private)' : JSON.stringify(after)) : ''];
  var r = sh.getRange(n + 1, 1, 1, line.length);
  r.setNumberFormat('@');
  r.setValues([line]);
  LOG_LAST_ = n + 1;
  delete ROW_CACHE_['Change log'];
}

/* ---------- who is calling ---------- */

var SYSTEM_ACTOR = { member_id: 'SYSTEM', name: 'System', role: 'Admin', kind: 'Agent' };

function memberById_(id) {
  return readRows_('Team').filter(function (m) { return m.member_id === id; })[0];
}

// v1 roles map onto the three v2 roles so an old Team tab keeps working.
function normRole_(r) {
  if (r === 'Owner' || r === 'Admin') return ROLES.ADMIN;
  if (r === 'Salesperson') return ROLES.SALES;
  if (r === 'Telecaller') return ROLES.TELE;
  return ROLES.SERVICE;
}

function actorFromMember_(m, extra) {
  if (!m) fail_('unauthorized', 'Unknown team member');
  if (m.active !== 'Yes') fail_('unauthorized', 'This team member is not active');
  var a = { member_id: m.member_id, name: m.name, role: normRole_(m.role), kind: m.kind };
  for (var k in (extra || {})) a[k] = extra[k];
  return a;
}

function actorFromKey_(key) {
  if (!key || String(key).length < 20) fail_('unauthorized', 'Missing or invalid access key');
  var raw = props_().getProperty('key_' + sha256_(String(key)));
  if (!raw) fail_('unauthorized', 'This access key is not valid or was revoked');
  var k = JSON.parse(raw);
  return actorFromMember_(memberById_(k.member_id), { key_label: k.label });
}

function isAdmin_(a) { return a.role === ROLES.ADMIN; }
function isSales_(a) { return a.role === ROLES.SALES; }
function isTele_(a) { return a.role === ROLES.TELE; }
function isService_(a) { return a.role === ROLES.SERVICE; }
function seesMoney_(a) { return isAdmin_(a) || isSales_(a); }

/* ---------- ownership ---------- */

function clientById_(id) { return readRows_('Clients').filter(function (c) { return c.client_id === id; })[0]; }

function clientIdOf_(table, rec) {
  if (!rec) return '';
  if (rec.client_id) return rec.client_id;
  if (table === 'Payments' && rec.billing_id) {
    var b = readRows_('Billing periods').filter(function (x) { return x.billing_id === rec.billing_id; })[0];
    return b ? b.client_id : '';
  }
  return '';
}

function ownsClient_(actor, clientId) {
  var c = clientId && clientById_(clientId);
  return !!c && c.salesperson === actor.member_id;
}

// Clients a person may see: everyone's for Admin and Service Team, only their own for a Salesperson, none for a Telecaller.
function visibleClientIds_(actor) {
  var out = {};
  if (isTele_(actor)) return out;
  readRows_('Clients').forEach(function (c) {
    if (isSales_(actor) ? c.salesperson === actor.member_id : (isAdmin_(actor) || c.approval !== 'Awaiting' && c.approval !== 'Rejected')) out[c.client_id] = c;
  });
  return out;
}

/* ---------- permissions ---------- */

var SALES_TABLES = { Clients: 1, Tasks: 1, Reminders: 1, Team: 1, Services: 1, 'Billing periods': 1, Payments: 1, 'Change requests': 1, Meetings: 1 };
var SERVICE_TABLES = { Clients: 1, Tasks: 1, Reminders: 1, Team: 1 };
var TELE_TABLES = { Meetings: 1, Team: 1 };
// Everything a Telecaller may call; the rest is refused before it runs.
var TELE_ACTIONS = { start: 1, whoami: 1, meta: 1, list: 1, get: 1, create: 1, meetings: 1 };

function canRead_(actor, table) {
  tableSpec_(table);
  if (isAdmin_(actor)) return true;
  if (isSales_(actor)) return !!SALES_TABLES[table];
  if (isTele_(actor)) return !!TELE_TABLES[table];
  return !!SERVICE_TABLES[table];
}

function rowVisible_(actor, table, r, vis) {
  if (isAdmin_(actor) || table === 'Team') return true;
  if (table === 'Meetings') return meetingVisible_(actor, r);
  if (table === 'Change requests') return r.requested_by === actor.member_id;
  if (table === 'Reminders') return r.owner === actor.member_id || (isSales_(actor) && !!vis[r.client_id]);
  if (table === 'Clients') return !!vis[r.client_id];
  if (isService_(actor) && table === 'Tasks') return !r.client_id || !!vis[r.client_id];
  var cid = clientIdOf_(table, r);
  return !!vis[cid];
}

function viewOf_(actor, table, r) {
  var o = clean_(r);
  if (table === 'Team' && !isAdmin_(actor)) { delete o.telegram_id; delete o.email; }
  if (table === 'Meetings' && isTele_(actor)) { delete o.outcome; delete o.client_id; }
  if (table === 'Clients' && isService_(actor)) o = { client_id: o.client_id, name: o.name, status: o.status, city: o.city };
  return o;
}

/* ---------- reading ---------- */

function apiList_(actor, p) {
  var table = p.table;
  if (!canRead_(actor, table)) fail_('forbidden', 'Your role cannot see ' + table);
  var vis = isAdmin_(actor) ? null : visibleClientIds_(actor);
  var f = p.filter || {};
  var rows = readRows_(table).filter(function (r) {
    if (!rowVisible_(actor, table, r, vis)) return false;
    for (var k in f) {
      var want = f[k];
      if (Array.isArray(want)) { if (want.indexOf(r[k]) < 0) return false; }
      else if (String(r[k]).toLowerCase() !== String(want).toLowerCase()) return false;
    }
    if (p.search && JSON.stringify(clean_(r)).toLowerCase().indexOf(String(p.search).toLowerCase()) < 0) return false;
    return true;
  });
  if (table === 'Change log' || table === 'Change requests') rows.reverse();
  var limit = Math.min(Number(p.limit) || 500, 2000);
  return { table: table, count: rows.length, rows: rows.slice(0, limit).map(function (r) { return viewOf_(actor, table, r); }) };
}

function findRow_(table, id) {
  var spec = tableSpec_(table).spec;
  return readRows_(table).filter(function (x) { return x[spec.id] === id; })[0];
}

function apiGet_(actor, p) {
  if (!canRead_(actor, p.table)) fail_('forbidden', 'Your role cannot see ' + p.table);
  var r = findRow_(p.table, p.id);
  if (!r || !rowVisible_(actor, p.table, r, isAdmin_(actor) ? null : visibleClientIds_(actor))) fail_('not_found', p.table + ' ' + p.id + ' not found');
  return viewOf_(actor, p.table, r);
}

/* ---------- writing ---------- */

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) fail_('busy', 'Another change is being saved, try again in a moment');
  // rows read before the lock may be out of date; who is calling is already settled, so Team stays
  for (var t in ROW_CACHE_) if (t !== 'Team') delete ROW_CACHE_[t];
  LOG_LAST_ = 0;
  // flush before letting go, so the next change sees everything written here
  try { return fn(); } finally { LOG_LAST_ = 0; SpreadsheetApp.flush(); lock.releaseLock(); }
}

// Builds and checks a new record without saving it.
function buildRecord_(table, input, actor) {
  var spec = tableSpec_(table).spec, rec = {};
  spec.columns.forEach(function (c) { if (c[0] !== spec.id) rec[c[0]] = checkValue_(table, c, (input || {})[c[0]]); });
  defaults_(table, rec, actor);
  normalise_(table, null, rec);
  checkRules_(table, null, rec);
  checkRefs_(table, rec);
  return rec;
}

// Saves a new row, assigns its ID and logs it. Callers hold the lock.
function appendRow_(table, rec, actor, channel, action) {
  var spec = tableSpec_(table).spec, rows = readRows_(table);
  rec[spec.id] = nextId_(table, rows);
  writeRow_(table, rows.length ? rows[rows.length - 1]._row + 1 : 2, rec);
  props_().setProperty('seq_' + table, String(parseInt(String(rec[spec.id]).replace(spec.prefix, ''), 10)));
  log_(actor, channel, action || 'create', table, rec[spec.id], null, rec);
  return rec;
}

function commitCreate_(actor, table, rec, channel) {
  appendRow_(table, rec, actor, channel);
  afterWrite_(table, null, rec, actor);
  return rec;
}

function apiCreate_(actor, p) { return withLock_(function () { return createLocked_(actor, p); }); }

// Callers hold the lock.
function createLocked_(actor, p) {
  var table = p.table, spec = tableSpec_(table).spec;
  if (spec.system || table === 'Billing periods') fail_('forbidden', table + ' is written by the system only');
  if (!canRead_(actor, table)) fail_('forbidden', 'Your role cannot add to ' + table);
  var rec = buildRecord_(table, p.record, actor);
  var opening = table === 'Services' ? normOpening_(p.opening || (p.record || {}).opening, rec) : null;
  if (table === 'Meetings') return createMeeting_(actor, rec, p._channel);
  if (isAdmin_(actor)) {
    var made = commitCreate_(actor, table, rec, p._channel);
    if (opening) applyOpening_(made, opening);
    return viewOf_(actor, table, made);
  }
  if (table === 'Reminders') {
    if (rec.owner !== actor.member_id) fail_('forbidden', 'You can add reminders for yourself only');
    if (rec.client_id && isSales_(actor) && !ownsClient_(actor, rec.client_id)) fail_('forbidden', 'That client is not yours');
    return viewOf_(actor, table, commitCreate_(actor, table, rec, p._channel));
  }
  if (!isSales_(actor)) fail_('forbidden', 'Your role cannot add to ' + table);
  if (table === 'Clients') {
    rec.salesperson = actor.member_id; rec.approval = 'Awaiting';
    commitCreate_(actor, table, rec, p._channel);
    var cr = makeRequest_(actor, table, 'Create', rec.client_id, rec, 'New client ' + rec.name, p._channel);
    var out = viewOf_(actor, table, rec); out.pending_approval = true; out.cr_id = cr.cr_id;
    return out;
  }
  if (['Services', 'Tasks', 'Payments'].indexOf(table) < 0) fail_('forbidden', 'Your role cannot add to ' + table);
  if (!ownsClient_(actor, clientIdOf_(table, rec))) fail_('forbidden', 'That client is not yours');
  var proposed = rec, summary = summarise_(table, rec);
  if (opening) { proposed = JSON.parse(JSON.stringify(rec)); proposed._opening = opening; summary += openingText_(opening); }
  return requestResult_(makeRequest_(actor, table, 'Create', '', proposed, summary, p._channel));
}

var SERVICE_TEAM_TASK_FIELDS = { delivered_qty: 1, status: 1, link: 1 };

function apiUpdate_(actor, p) {
  var table = p.table, spec = tableSpec_(table).spec;
  if (spec.system) fail_('forbidden', table + ' is written by the system only');
  return withLock_(function () {
    var row = findRow_(table, p.id);
    if (!row) fail_('not_found', table + ' ' + p.id + ' not found');
    var before = clean_(row), after = clean_(row), changes = p.changes || {}, changed = {};
    spec.columns.forEach(function (c) {
      if (c[0] === spec.id || !Object.prototype.hasOwnProperty.call(changes, c[0])) return;
      after[c[0]] = checkValue_(table, c, changes[c[0]]);
      if (String(after[c[0]]) !== String(before[c[0]])) changed[c[0]] = after[c[0]];
    });
    if (!Object.keys(changed).length) return viewOf_(actor, table, after);
    if (table === 'Meetings') {
      if (!meetingVisible_(actor, row)) fail_('not_found', table + ' ' + p.id + ' not found');
      checkMeetingChange_(actor, before, changed);
    } else if (!isAdmin_(actor)) {
      var vis = visibleClientIds_(actor);
      if (!rowVisible_(actor, table, row, vis)) fail_('not_found', table + ' ' + p.id + ' not found');
      if (table === 'Reminders') {
        if (before.owner !== actor.member_id || after.owner !== actor.member_id) fail_('forbidden', 'You can change your own reminders only');
      } else if (isService_(actor)) {
        if (table !== 'Tasks') fail_('forbidden', 'The Service Team can update tasks only');
        Object.keys(changed).forEach(function (k) { if (!SERVICE_TEAM_TASK_FIELDS[k]) fail_('forbidden', 'The Service Team can change delivered count, status and link only'); });
      } else {
        if (['Clients', 'Services', 'Tasks', 'Payments'].indexOf(table) < 0) fail_('forbidden', 'Your role cannot change ' + table);
        if (changed.salesperson || changed.approval) fail_('forbidden', 'Only an Admin can change the salesperson or approval');
        if (!ownsClient_(actor, clientIdOf_(table, after))) fail_('forbidden', 'That client is not yours');
        normalise_(table, before, after); checkRules_(table, before, after); checkRefs_(table, after);
        return requestResult_(makeRequest_(actor, table, 'Update', p.id, changed, summarise_(table, after, changed), p._channel));
      }
    }
    return viewOf_(actor, table, commitUpdate_(actor, table, row._row, before, after, p._channel));
  });
}

function commitUpdate_(actor, table, rowNum, before, after, channel) {
  normalise_(table, before, after);
  checkRules_(table, before, after);
  checkRefs_(table, after);
  writeRow_(table, rowNum, after);
  log_(actor, channel, 'update', table, after[tableSpec_(table).spec.id], before, after);
  afterWrite_(table, before, after, actor);
  return after;
}

// System updates (rules, jobs) skip permission checks but keep the log.
function systemUpdate_(table, id, changes, channel) { return updateAs_(SYSTEM_ACTOR, table, id, changes, channel || 'System'); }

function updateAs_(actor, table, id, changes, channel) {
  var row = findRow_(table, id);
  if (!row) return null;
  var before = clean_(row), after = clean_(row);
  for (var k in changes) after[k] = changes[k];
  if (JSON.stringify(before) === JSON.stringify(after)) return after;
  writeRow_(table, row._row, after);
  log_(actor, channel, 'update', table, id, before, after);
  return after;
}

var ARCHIVE_VALUE = {
  Clients: ['status', 'Ended'], Services: ['status', 'Ended'], Tasks: ['status', 'Archived'],
  Reminders: ['status', 'Archived'], Team: ['active', 'No'], Meetings: ['status', 'Cancelled'], 'Billing periods': ['status', 'Cancelled']
};

function apiArchive_(actor, p) {
  var a = ARCHIVE_VALUE[p.table];
  if (!a) fail_('not_archivable', p.table + ' records cannot be archived; update or delete them instead');
  if (!isAdmin_(actor)) fail_('forbidden', 'Only an Admin can archive');
  return withLock_(function () {
    var row = findRow_(p.table, p.id);
    if (!row) fail_('not_found', p.table + ' ' + p.id + ' not found');
    var before = clean_(row), after = clean_(row); after[a[0]] = a[1];
    return commitUpdate_(actor, p.table, row._row, before, after, p._channel);
  });
}

// What must not exist before a row can be deleted.
var DELETE_BLOCKERS = {
  Clients: [['Services', 'client_id'], ['Tasks', 'client_id']],
  Services: [['Billing periods', 'service_id']],
  'Billing periods': [['Payments', 'billing_id']]
};
var DELETABLE = { Clients: 1, Services: 1, 'Billing periods': 1, Payments: 1, Tasks: 1, Reminders: 1, Costs: 1, 'Cost rates': 1, Meetings: 1 };

// Removes a wrongly entered row for good. The full row is kept in the Change log so it can be restored.
function apiDelete_(actor, p) {
  var table = p.table;
  if (!DELETABLE[table]) fail_('not_deletable', table + ' records cannot be deleted; archive them instead');
  if (!isAdmin_(actor)) fail_('forbidden', 'Only an Admin can delete');
  return withLock_(function () {
    var row = findRow_(table, p.id);
    if (!row) fail_('not_found', table + ' ' + p.id + ' not found');
    (DELETE_BLOCKERS[table] || []).forEach(function (b) {
      var n = readRows_(b[0]).filter(function (x) { return x[b[1]] === p.id; }).length;
      if (n) fail_('in_use', p.id + ' still has ' + n + ' ' + b[0].toLowerCase() + '; delete those first, or archive it instead');
    });
    sheet_(table).deleteRow(row._row);
    delete ROW_CACHE_[table];
    log_(actor, p._channel, 'delete', table, p.id, clean_(row), null);
    afterWrite_(table, clean_(row), null, actor);
    return { deleted: p.id };
  });
}

/* ---------- defaults and rules per table ---------- */

function defaults_(table, rec, actor) {
  var t = today_();
  if (table === 'Clients') {
    if (!rec.status) rec.status = 'Active';
    if (!rec.approval) rec.approval = 'Approved';
    if (!rec.salesperson && isSales_(actor)) rec.salesperson = actor.member_id;
    if (!rec.start_date) rec.start_date = t;
  }
  if (table === 'Services') {
    if (!rec.status) rec.status = 'Active';
    if (!rec.contract_type) rec.contract_type = 'Monthly';
    if (!rec.start_date) rec.start_date = t;
    if (!rec.next_due_date) rec.next_due_date = rec.start_date;
  }
  if (table === 'Tasks') {
    if (!rec.status) rec.status = 'Open';
    if (rec.package_qty === '' || rec.package_qty === null) rec.package_qty = 1;
    if (rec.delivered_qty === '' || rec.delivered_qty === null) rec.delivered_qty = 0;
    if (!rec.start_date) rec.start_date = t;
  }
  if (table === 'Payments') {
    if (!rec.date) rec.date = t;
    if (!rec.method) rec.method = 'Bank';
    if (rec.billing_id && !rec.client_id) rec.client_id = clientIdOf_('Payments', rec);
    if ((rec.amount_inr === '' || rec.amount_inr === null) && rec.billing_id) {
      var b = findRow_('Billing periods', rec.billing_id);
      if (b) rec.amount_inr = Math.max((Number(b.amount_inr) || 0) - (Number(b.received_inr) || 0), 0);
    }
  }
  if (table === 'Costs') {
    if (!rec.billing_cycle) rec.billing_cycle = 'One-time';
    if (!rec.repeat) rec.repeat = rec.billing_cycle === 'One-time' ? 'No' : 'Yes';
    if (!rec.bill_date) rec.bill_date = t;
    if (!rec.category) rec.category = 'Other';
  }
  if (table === 'Reminders') {
    if (!rec.status) rec.status = 'Open';
    if (!rec.owner) rec.owner = actor.member_id === 'SYSTEM' ? '' : actor.member_id;
  }
  if (table === 'Meetings') {
    if (!rec.status) rec.status = 'Scheduled';
    if (!rec.mode) rec.mode = 'In person';
    if (!rec.duration_min) rec.duration_min = MEETING_MINUTES_DEFAULT;
    if (!rec.salesperson && seesMoney_(actor) && actor.member_id !== 'SYSTEM') rec.salesperson = actor.member_id;
  }
  if (table === 'Team') { if (!rec.active) rec.active = 'Yes'; if (!rec.kind) rec.kind = 'Person'; if (!rec.role) rec.role = ROLES.SERVICE; }
}

// Derived values kept in step on every write.
function normalise_(table, before, rec) {
  if (table === 'Tasks') {
    var pk = Number(rec.package_qty) || 0, dv = Number(rec.delivered_qty) || 0;
    if (rec.status !== 'Archived') {
      if (pk > 0 && dv >= pk) rec.status = 'Done';
      else if (rec.status === 'Done' && before && before.status === 'Done' && dv < pk) rec.status = 'Open';
      else if (rec.status === 'Done' && (!before || before.status !== 'Done')) rec.delivered_qty = pk;
    }
  }
  if (table === 'Payments' && rec.billing_id) rec.client_id = clientIdOf_('Payments', { billing_id: rec.billing_id });
}

function checkRules_(table, before, rec) {
  if (table === 'Meetings') checkMeeting_(before, rec);
  if (table === 'Clients' && !rec.name) fail_('bad_value', 'A client needs a name');
  if (table === 'Services') {
    if (!rec.client_id) fail_('bad_value', 'A service needs a client_id');
    if (!rec.service) fail_('bad_value', 'Pick the service');
    if (!(Number(rec.amount_inr) > 0)) fail_('bad_value', 'amount_inr must be more than 0');
    if (rec.end_date && rec.end_date < rec.start_date) fail_('bad_value', 'end_date is before start_date');
  }
  if (table === 'Tasks') {
    if (!rec.client_id) fail_('bad_value', 'A task needs a client_id');
    if (!rec.title) rec.title = (rec.type || 'Work') + (rec.start_date ? ' ' + rec.start_date.slice(0, 7) : '');
    if (Number(rec.delivered_qty) < 0) fail_('bad_value', 'delivered_qty cannot be negative');
    if (Number(rec.delivered_qty) > Number(rec.package_qty)) fail_('bad_value', 'Delivered (' + rec.delivered_qty + ') cannot be more than the package (' + rec.package_qty + ')');
    if (rec.end_date && rec.start_date && rec.end_date < rec.start_date) fail_('bad_value', 'end_date is before start_date');
  }
  if (table === 'Payments') {
    if (!rec.billing_id) fail_('bad_value', 'A payment needs a billing_id');
    if (!(Number(rec.amount_inr) > 0)) fail_('bad_value', 'amount_inr must be more than 0');
    var b = findRow_('Billing periods', rec.billing_id);
    if (b && closed_(b)) fail_('bad_value', rec.billing_id + ' is ' + b.status.toLowerCase());
  }
  if (table === 'Costs' && !(Number(rec.amount_inr) > 0)) fail_('bad_value', 'amount_inr must be more than 0');
  if (table === 'Costs' && !rec.particular) fail_('bad_value', 'Say what the cost is (particular)');
  if (table === 'Reminders' && !rec.text) fail_('bad_value', 'A reminder needs text');
}

function afterWrite_(table, before, after, actor) {
  if (table === 'Payments') {
    var ids = {}; if (before) ids[before.billing_id] = 1; if (after) ids[after.billing_id] = 1;
    Object.keys(ids).forEach(function (id) { if (id) refreshBilling_(id); });
  }
  if (table === 'Services' && after) generateBilling_(today_(), after.service_id);
  if (table === 'Meetings' && after) pingMeeting_(before, after, actor);
  if (table === 'Clients' && !after) reopenMeetings_(before.client_id);
  if (table === 'Tasks' && after) pingAssignee_(before, after, actor);
}

function pingAssignee_(before, after, actor) {
  var changedAssignee = !before || before.assigned_to !== after.assigned_to;
  var changedDue = before && before.end_date !== after.end_date;
  if (!after.assigned_to || (!changedAssignee && !changedDue) || after.assigned_to === actor.member_id) return;
  try {
    var m = memberById_(after.assigned_to);
    if (m && m.telegram_id && m.active === 'Yes') {
      var c = clientById_(after.client_id);
      tgSend_(m.telegram_id, (changedAssignee ? 'New for you: ' : 'Deadline changed: ') + after.title +
        (c ? ' (' + c.name + ')' : '') + ', ' + after.package_qty + ' ' + (after.type || '') + (after.end_date ? ', by ' + after.end_date : '') + ' [' + after.task_id + ']');
    }
  } catch (e) { console.warn('assignment ping failed: ' + e); }
}

/* ---------- change requests (Salesperson changes wait for an Admin) ---------- */

function summarise_(table, rec, changed) {
  var c = clientById_(clientIdOf_(table, rec)), who = c ? c.name : '';
  if (changed) return 'Change ' + table.toLowerCase() + ' ' + (rec[tableSpec_(table).spec.id] || '') + (who ? ' (' + who + ')' : '') + ': ' +
    Object.keys(changed).map(function (k) { return k + ' to ' + changed[k]; }).join(', ');
  if (table === 'Services') return 'New service for ' + who + ': ' + rec.service + (rec.campaign ? ' (' + rec.campaign + ')' : '') + ', ' + inr_(rec.amount_inr) + ' ' + String(rec.contract_type).toLowerCase();
  if (table === 'Payments') return 'Payment from ' + who + ': ' + inr_(rec.amount_inr) + ' on ' + rec.date + ' for ' + rec.billing_id;
  if (table === 'Tasks') return 'New task for ' + who + ': ' + rec.title + ', ' + rec.package_qty + ' ' + (rec.type || '');
  return 'New ' + table.toLowerCase() + (who ? ' for ' + who : '');
}

function makeRequest_(actor, table, action, recordId, proposed, summary, channel) {
  var cr = { requested_by: actor.member_id, requested_at: nowIso_(), table: table, record_id: recordId || '', action: action,
    proposed: JSON.stringify(proposed), summary: summary, status: 'Pending', decided_by: '', decided_at: '', reason: '' };
  appendRow_('Change requests', cr, actor, channel, 'request');
  notifyAdmins_('Approval needed from ' + actor.name + ': ' + summary + ' [' + cr.cr_id + ']',
    [[{ text: 'Approve', callback_data: 'apr:' + cr.cr_id }, { text: 'Reject', callback_data: 'rej:' + cr.cr_id }]]);
  return cr;
}

function requestResult_(cr) {
  return { pending_approval: true, cr_id: cr.cr_id, summary: cr.summary, message: 'Sent to an Admin for approval' };
}

function notifyAdmins_(text, buttons) {
  try {
    readRows_('Team').forEach(function (m) {
      if (m.active === 'Yes' && m.telegram_id && normRole_(m.role) === ROLES.ADMIN) tgSend_(m.telegram_id, text, buttons);
    });
  } catch (e) { console.warn('admin notify failed: ' + e); }
}

function apiApprovals_(actor, p) {
  if (!seesMoney_(actor)) fail_('forbidden', 'Your role has no approvals');
  var team = {}; readRows_('Team').forEach(function (m) { team[m.member_id] = m.name; });
  var rows = readRows_('Change requests').filter(function (r) {
    if (!isAdmin_(actor) && r.requested_by !== actor.member_id) return false;
    return p.status ? r.status === p.status : true;
  }).reverse().slice(0, Number(p.limit) || 100);
  return rows.map(function (r) {
    var o = clean_(r); o.proposed = JSON.parse(r.proposed || '{}'); o.requested_by_name = team[r.requested_by] || r.requested_by;
    if (r.action === 'Update' && r.status === 'Pending') { var cur = findRow_(r.table, r.record_id); o.current = cur ? clean_(cur) : null; }
    return o;
  });
}

function apiDecide_(actor, p) {
  if (!isAdmin_(actor)) fail_('forbidden', 'Only an Admin can approve or reject');
  return withLock_(function () {
    var cr = findRow_('Change requests', p.cr_id);
    if (!cr) fail_('not_found', 'No change request ' + p.cr_id);
    if (cr.status !== 'Pending') fail_('already_decided', p.cr_id + ' was already ' + cr.status.toLowerCase());
    var proposed = JSON.parse(cr.proposed || '{}'), result = null, approve = p.approve === true || p.approve === 'true' || p.decision === 'Approve';
    if (approve) {
      if (cr.action === 'Create' && cr.table === 'Clients') {
        result = systemUpdate_('Clients', cr.record_id, { approval: 'Approved' }, p._channel);
        readRows_('Services').forEach(function (s) { if (s.client_id === cr.record_id) generateBilling_(today_(), s.service_id); });
        log_(actor, p._channel, 'approve', 'Clients', cr.record_id, null, null);
      } else if (proposed._op) {
        result = applyContractRequest_(actor, cr, proposed, p._channel);
      } else if (cr.action === 'Create') {
        var requester = actorFromMember_(memberById_(cr.requested_by));
        var rec = buildRecord_(cr.table, proposed, requester);
        result = commitCreate_(actor, cr.table, rec, p._channel);
        if (cr.table === 'Services' && proposed._opening) applyOpening_(result, proposed._opening);
      } else {
        var row = findRow_(cr.table, cr.record_id);
        if (!row) fail_('not_found', cr.table + ' ' + cr.record_id + ' no longer exists');
        var before = clean_(row), after = clean_(row);
        for (var k in proposed) after[k] = proposed[k];
        result = commitUpdate_(actor, cr.table, row._row, before, after, p._channel);
      }
    } else if (cr.action === 'Create' && cr.table === 'Clients') {
      systemUpdate_('Clients', cr.record_id, { approval: 'Rejected' }, p._channel);
      reopenMeetings_(cr.record_id, p._channel);
    }
    var done = systemUpdate_('Change requests', cr.cr_id, { status: approve ? 'Approved' : 'Rejected', decided_by: actor.member_id,
      decided_at: nowIso_(), reason: approve ? '' : String(p.reason || '') }, p._channel);
    try {
      var m = memberById_(cr.requested_by);
      if (m && m.telegram_id) tgSend_(m.telegram_id, (approve ? 'Approved: ' : 'Rejected: ') + cr.summary + (approve ? '' : (p.reason ? '. Reason: ' + p.reason : '')) + ' [' + cr.cr_id + ']');
    } catch (e) { console.warn(e); }
    return { cr: clean_(done), record: result ? clean_(result) : null };
  });
}

/* ---------- billing periods: created ahead of each renewal, statuses kept in step ---------- */

var MONTHS_SHORT_ = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
var CONTRACT_MONTHS = { Monthly: 1, Quarterly: 3, 'Six-monthly': 6, Yearly: 12 };
var RENEWAL_NOTICE_DAYS = 7;

function monthsIn_(contractType) { return CONTRACT_MONTHS[contractType] || 1; }
function graceDays_() { var g = Number(props_().getProperty('GRACE_DAYS')); return isNaN(g) || props_().getProperty('GRACE_DAYS') === null ? GRACE_DAYS_DEFAULT : g; }
function balance_(b) { return Math.max((Number(b.amount_inr) || 0) - (Number(b.received_inr) || 0), 0); }

// Where an unpaid balance stands on day t, from its due date alone.
function billingStage_(b, t) {
  if (b.due_date > t) return 'Upcoming';
  if (b.due_date.slice(0, 7) < t.slice(0, 7)) return 'Past overdue';
  if (daysBetween_(b.due_date, t) > graceDays_()) return 'Overdue';
  return 'Pending';
}

function billingStatus_(b, t) {
  if (closed_(b)) return b.status;
  var amt = Number(b.amount_inr) || 0, got = Number(b.received_inr) || 0;
  if (amt > 0 && got >= amt) return 'Received';
  if (got > 0) return 'Partly paid';
  return billingStage_(b, t);
}

// Sums a period's payments and stores received_inr and status.
function refreshBilling_(billingId) {
  var b = findRow_('Billing periods', billingId);
  if (!b) return null;
  var got = readRows_('Payments').filter(function (p) { return p.billing_id === billingId; })
    .reduce(function (s, p) { return s + (Number(p.amount_inr) || 0); }, 0);
  var next = { received_inr: got }; var tmp = clean_(b); tmp.received_inr = got;
  next.status = billingStatus_(tmp, today_());
  return systemUpdate_('Billing periods', billingId, next);
}

function clientIsLive_(c) { return c && (c.status === 'Active' || !c.status) && c.approval !== 'Awaiting' && c.approval !== 'Rejected'; }

// Creates every billing period that is due within the notice window, for one service or all.
// Catches up on past periods too, so a service entered with an old start date gets its history.
function generateBilling_(t, serviceId) {
  var created = [];
  readRows_('Services').forEach(function (s) {
    if (serviceId && s.service_id !== serviceId) return;
    if (s.status !== 'Active' || !s.next_due_date) return;
    var c = clientById_(s.client_id);
    if (!clientIsLive_(c)) return;
    var due = s.next_due_date, n = monthsIn_(s.contract_type), horizon = addDays_(t, RENEWAL_NOTICE_DAYS), guard = 0;
    while (due <= horizon && (!s.end_date || due <= s.end_date) && guard++ < 120) {
      var b = { service_id: s.service_id, client_id: s.client_id, period_start: due, period_end: addDays_(addMonths_(due, n), -1),
        due_date: due, amount_inr: Number(s.amount_inr) || 0, received_inr: 0, status: '', invoice_no: '', invoice_date: '' };
      b.status = billingStatus_(b, t);
      appendRow_('Billing periods', b, SYSTEM_ACTOR, 'System');
      if (due === s.start_date) applyStoredOpening_(s, b);
      // Every billing period gets its task: the units the fee covers (1 when none are given).
      var qty = Number(s.included_units) > 0 ? Number(s.included_units) : 1, past = b.period_end < t;
      appendRow_('Tasks', { client_id: s.client_id, service_id: s.service_id, billing_id: b.billing_id, type: s.service,
        title: autoTitle_(s, due), package_qty: qty, delivered_qty: past ? qty : 0,
        start_date: b.period_start, end_date: b.period_end, assigned_to: '', status: past ? 'Done' : 'Open', link: '' }, SYSTEM_ACTOR, 'System');
      created.push({ billing: b, client: c, service: s });
      due = addMonths_(due, n);
    }
    if (due !== s.next_due_date) systemUpdate_('Services', s.service_id, { next_due_date: due });
  });
  // past periods caught up on, and one due today when it was just entered, need no notice
  created.forEach(function (x) { if (x.billing.due_date > t) renewalNotice_(x, t); });
  return created;
}

function renewalNotice_(x, t) {
  var left = daysBetween_(t, x.billing.due_date);
  var text = 'Renewal ' + (left === 0 ? 'today' : 'in ' + left + ' day' + (left === 1 ? '' : 's')) + ': ' + x.client.name + ', ' + x.service.service +
    (x.service.campaign ? ' (' + x.service.campaign + ')' : '') + ', ' + inr_(x.billing.amount_inr) + ' ' + x.service.contract_type.toLowerCase() + ', due ' + x.billing.due_date + ' [' + x.billing.billing_id + ']';
  notifyMoneyPeople_(x.client, text);
}

// Sends to every Admin and to the client's salesperson.
function notifyMoneyPeople_(client, text, buttons) {
  try {
    readRows_('Team').forEach(function (m) {
      if (m.active !== 'Yes' || !m.telegram_id) return;
      if (normRole_(m.role) === ROLES.ADMIN || (client && client.salesperson === m.member_id)) tgSend_(m.telegram_id, text, buttons);
    });
  } catch (e) { console.warn('notify failed: ' + e); }
}

// Recomputes every open period's status; returns the ones whose unpaid balance turned Overdue today.
function refreshStatuses_(t) {
  var turned = [], y = addDays_(t, -1);
  readRows_('Billing periods').forEach(function (b) {
    if (closed_(b) || b.status === 'Received') return;
    var s = billingStatus_(b, t);
    if (s !== b.status) systemUpdate_('Billing periods', b.billing_id, { status: s });
    if (balance_(b) > 0 && billingStage_(b, t) === 'Overdue' && billingStage_(b, y) === 'Pending') turned.push(b);
  });
  return turned;
}

function runRules_(t) {
  t = t || today_();
  var created = generateBilling_(t, null);
  endFinished_(t);
  var turned = refreshStatuses_(t);
  return { created: created.length, turned_overdue: turned };
}

/* ---------- anchor clients ---------- */

function serviceMonthly_(s) { return Math.round((Number(s.amount_inr) || 0) / monthsIn_(s.contract_type)); }

function isAnchor_(monthly) { return (Number(monthly) || 0) >= ANCHOR_MONTHLY_INR; }

/* ---------- costs ---------- */

// What one cost row adds to month m (YYYY-MM). Yearly bills are spread evenly over 12 months.
function costInMonth_(c, m) {
  var amt = Number(c.amount_inr) || 0, start = (c.bill_date || '').slice(0, 7);
  if (!amt || !start || m < start) return 0;
  var stop = c.end_date ? c.end_date.slice(0, 7) : '';
  if (stop && m > stop) return 0;
  if (c.billing_cycle === 'One-time') return m === start ? amt : 0;
  if (c.billing_cycle === 'Monthly') return (c.repeat === 'Yes' || m === start) ? amt : 0;
  // Yearly
  if (c.repeat !== 'Yes' && m > monthAdd_(start, 11)) return 0;
  return Math.round(amt / 12);
}

function rateFor_(rates, service, date) {
  return rates.filter(function (r) { return r.service === service && (!r.effective_from || r.effective_from <= date); })
    .sort(function (a, b) { return String(b.effective_from).localeCompare(String(a.effective_from)); })[0] || null;
}

// Delivery cost of a task: delivered units x the cost rate in force when it started.
function taskCost_(task, rates) {
  var r = rateFor_(rates, task.type, task.start_date || today_());
  return r ? (Number(task.delivered_qty) || 0) * (Number(r.cost_inr) || 0) : 0;
}

/* ---------- opening fee status, set when a service is added ----------
   The client form asks whether the first period's fee is Collected (date and amount
   received) or Pending (the date it fell due). Collected becomes a Payment on the first
   billing period; Pending sets that period's due date. If the first period does not exist
   yet (start date more than a week ahead, or the client still awaits approval), the entry
   is kept in a script property and applied when the period is created. */
function normOpening_(op, svc) {
  if (!op || !op.status) return null;
  var st = String(op.status).trim().toLowerCase();
  if (st === 'received') st = 'collected';
  if (st !== 'collected' && st !== 'pending') fail_('bad_value', 'Fee status must be Collected or Pending');
  var fee = Number(svc.amount_inr) || 0;
  if (st === 'pending') {
    var dp = op.date_pending ? checkValue_('Billing periods', ['due_date', 'date'], op.date_pending) : svc.start_date;
    return { status: 'Pending', date_pending: dp };
  }
  var amt = op.amount_collected === undefined || op.amount_collected === '' ? fee : checkValue_('Payments', ['amount_inr', 'number'], op.amount_collected);
  if (!(amt > 0)) fail_('bad_value', 'The amount collected must be more than 0');
  if (amt > fee) fail_('bad_value', 'The amount collected (' + amt + ') is more than the fee (' + fee + ')');
  var dc = op.date_collected ? checkValue_('Payments', ['date', 'date'], op.date_collected) : today_();
  if (dc > today_()) fail_('bad_value', 'The date collected cannot be in the future');
  var method = op.method && SCHEMA.lists.payment_method.indexOf(op.method) >= 0 ? op.method : 'Other';
  return { status: 'Collected', date_collected: dc, amount_collected: amt, method: method };
}

function openingText_(op) {
  return op.status === 'Collected' ? ', ' + op.amount_collected + ' collected on ' + op.date_collected : ', pending from ' + op.date_pending;
}

function firstPeriod_(svc) {
  return readRows_('Billing periods').filter(function (b) { return b.service_id === svc.service_id && b.period_start === svc.start_date; })[0] || null;
}

function applyOpening_(svc, op) {
  var b = firstPeriod_(svc);
  if (b) return applyOpeningTo_(b, op);
  props_().setProperty('opening_' + svc.service_id, JSON.stringify(op));
  return null;
}

function applyStoredOpening_(svc, b) {
  var key = 'opening_' + svc.service_id, raw = props_().getProperty(key);
  if (!raw) return;
  props_().deleteProperty(key);
  applyOpeningTo_(b, JSON.parse(raw));
}

function applyOpeningTo_(b, op) {
  if (op.status === 'Collected') {
    var pay = buildRecord_('Payments', { billing_id: b.billing_id, amount_inr: op.amount_collected, date: op.date_collected, method: op.method, note: 'Entered with the service' }, SYSTEM_ACTOR);
    commitCreate_(SYSTEM_ACTOR, 'Payments', pay, 'System');
  } else if (op.date_pending && op.date_pending !== b.due_date) {
    systemUpdate_('Billing periods', b.billing_id, { due_date: op.date_pending });
    refreshBilling_(b.billing_id);
  }
  return findRow_('Billing periods', b.billing_id);
}

/* ---------- contract changes: edit a period, decline it, end a contract, restart it ----------
   Each action first builds a plan (checks everything, writes nothing). An Admin's plan is applied at
   once; a Salesperson's is stored as a change request and planned again when an Admin approves it. */

function closed_(b) { return b.status === 'Cancelled' || b.status === 'Declined'; }

function dateParam_(name, v, fallback) {
  var d = checkValue_('Billing periods', [name, 'date'], v === undefined || v === null || v === '' ? fallback : v);
  if (d && addDays_(d, 0) !== d) fail_('bad_value', name + ' is not a real date: ' + d);
  return d;
}
function yes_(v) { return v === true || v === 'true' || v === 'Yes'; }

// Periods of a service that still count (not cancelled or declined), oldest first.
function livePeriods_(serviceId) {
  return readRows_('Billing periods').filter(function (b) { return b.service_id === serviceId && !closed_(b); })
    .sort(function (a, b) { return a.period_start.localeCompare(b.period_start); });
}
function periodTasks_(billingId) {
  return readRows_('Tasks').filter(function (x) { return x.billing_id === billingId && x.status !== 'Archived'; });
}
function autoTitle_(s, start) {
  return s.service + (s.campaign ? ' (' + s.campaign + ')' : '') + ' \u00b7 ' + MONTHS_SHORT_[Number(start.slice(5, 7)) - 1] + ' ' + start.slice(0, 4);
}
function serviceLabel_(s) {
  var c = clientById_(s.client_id);
  return (c ? c.name + ', ' : '') + s.service + (s.campaign ? ' (' + s.campaign + ')' : '');
}

// True when no other service of this client carries on.
function lastService_(services, s) {
  return !services.some(function (x) { return x.client_id === s.client_id && x.service_id !== s.service_id && x.status !== 'Ended' && !x.end_date; });
}

// Moves a period, and its tasks with it. deliveryBy is optional: a deadline equal to the old end follows the new end.
function movePeriod_(actor, s, b, next, deliveryBy, channel) {
  updateAs_(actor, 'Billing periods', b.billing_id, next, channel);
  periodTasks_(b.billing_id).forEach(function (x) {
    var ch = { start_date: next.period_start };
    if (x.title === autoTitle_(s, b.period_start)) ch.title = autoTitle_(s, next.period_start);
    if (deliveryBy) ch.end_date = deliveryBy;
    else if (!x.end_date || x.end_date === b.period_end || x.end_date < next.period_start) ch.end_date = next.period_end;
    var after = updateAs_(actor, 'Tasks', x.task_id, ch, channel);
    if (after.status === 'Open') pingAssignee_(clean_(x), after, actor);
  });
  refreshBilling_(b.billing_id);
}

function planEditPeriod_(b, p) {
  if (closed_(b)) fail_('bad_value', b.billing_id + ' is ' + b.status.toLowerCase() + ' and cannot be edited');
  var s = findRow_('Services', b.service_id);
  if (!s) fail_('not_found', 'The service of ' + b.billing_id + ' no longer exists');
  var next = { period_start: dateParam_('period_start', p.period_start, b.period_start), period_end: dateParam_('period_end', p.period_end, b.period_end),
    due_date: dateParam_('due_date', p.due_date, b.due_date), amount_inr: p.amount_inr === undefined || p.amount_inr === '' ? Number(b.amount_inr) || 0 : checkValue_('Billing periods', ['amount_inr', 'number'], p.amount_inr) };
  if (next.period_end < next.period_start) fail_('bad_value', 'The period ends before it starts');
  if (!(next.amount_inr > 0)) fail_('bad_value', 'The fee must be more than 0');
  if (next.amount_inr < (Number(b.received_inr) || 0)) fail_('bad_value', inr_(b.received_inr) + ' is already received for this period, so the fee cannot be less than that');
  var deliveryBy = dateParam_('delivery_by', p.delivery_by, '');
  if (deliveryBy && deliveryBy < next.period_start) fail_('bad_value', 'The delivery deadline is before the period starts');

  var live = livePeriods_(s.service_id), later = live.filter(function (x) { return x.period_start > b.period_start; }), shift = yes_(p.shift_following);
  if (!shift && later.length && next.period_start >= later[0].period_start) fail_('bad_value', 'The next period starts on ' + later[0].period_start + '. Tick "Shift the following periods too", or pick an earlier start.');
  var show = {};
  ['period_start', 'period_end', 'due_date', 'amount_inr'].forEach(function (k) { if (String(next[k]) !== String(b[k] === null ? '' : b[k])) show[k] = next[k]; });
  if (deliveryBy && periodTasks_(b.billing_id).some(function (x) { return x.end_date !== deliveryBy; })) show.delivery_by = deliveryBy;
  var params = { period_start: next.period_start, period_end: next.period_end, due_date: next.due_date, amount_inr: next.amount_inr, delivery_by: deliveryBy, shift_following: shift };
  var summary = 'Edit billing period of ' + serviceLabel_(s) + ': ' + Object.keys(show).map(function (k) { return k.replace('_inr', '').replace(/_/g, ' ') + ' to ' + show[k]; }).join(', ') + (shift ? ', and shift the following periods' : '');
  return { params: params, show: show, summary: summary, nothing: !Object.keys(show).length && !shift, apply: function (actor, channel) {
    movePeriod_(actor, s, b, next, deliveryBy, channel);
    var sv = {}, months = monthsIn_(s.contract_type), lastEnd = later.length ? later[later.length - 1].period_end : b.period_end, newLast = later.length ? lastEnd : next.period_end;
    if (shift) {
      var start = addDays_(next.period_end, 1);
      later.forEach(function (x) {
        var end = addDays_(addMonths_(start, months), -1);
        movePeriod_(actor, s, x, { period_start: start, period_end: end, due_date: addDays_(start, daysBetween_(x.period_start, x.due_date)) }, '', channel);
        newLast = end; start = addDays_(end, 1);
      });
      sv.next_due_date = start;
    }
    // a contract set to end with its last period still ends with it after the move
    if (s.status !== 'Ended' && s.end_date && s.end_date === lastEnd && newLast !== lastEnd) { sv.end_date = newLast; sv.next_due_date = addDays_(newLast, 1); }
    if (Object.keys(sv).length) updateAs_(actor, 'Services', s.service_id, sv, channel);
    generateBilling_(today_(), s.service_id);
    return { billing: clean_(findRow_('Billing periods', b.billing_id)), shifted: shift ? later.length : 0 };
  } };
}

// Takes a period out of what is owed. Work already delivered stays on record; the rest of its task is closed.
function closePeriod_(actor, b, on, reason, channel) {
  updateAs_(actor, 'Billing periods', b.billing_id, { status: 'Declined', declined_on: on, decline_reason: reason }, channel);
  periodTasks_(b.billing_id).forEach(function (x) {
    var done = Number(x.delivered_qty) || 0;
    updateAs_(actor, 'Tasks', x.task_id, done > 0 ? { package_qty: done, status: 'Done' } : { status: 'Archived' }, channel);
  });
}

function setEndClient_(s, on) {
  if (on) props_().setProperty('endclient_' + s.client_id, '1'); else props_().deleteProperty('endclient_' + s.client_id);
}

function planDecline_(b, p) {
  if (closed_(b)) fail_('bad_value', b.billing_id + ' is already ' + b.status.toLowerCase());
  var s = findRow_('Services', b.service_id);
  if (!s) fail_('not_found', 'The service of ' + b.billing_id + ' no longer exists');
  if (Number(b.received_inr) > 0) fail_('bad_value', inr_(b.received_inr) + ' is already received for this period, so it cannot be declined. End the contract after it instead.');
  var live = livePeriods_(s.service_id), drop = live.filter(function (x) { return x.period_start >= b.period_start; });
  var paid = drop.filter(function (x) { return Number(x.received_inr) > 0; })[0];
  if (paid) fail_('bad_value', 'The client has paid for a later period (from ' + paid.period_start + '), so the contract cannot end here');
  var on = dateParam_('date', p.date, today_()), reason = String(p.reason || '').trim();
  if (on > today_()) fail_('bad_value', 'The date they declined cannot be in the future');
  var before = live.filter(function (x) { return x.period_start < b.period_start; }).pop();
  var end = before ? before.period_end : addDays_(b.period_start, -1);
  if (end < s.start_date) end = s.start_date;
  var over = !before || end < today_(), endClient = yes_(p.end_client);
  return { params: { date: on, reason: reason, end_client: endClient }, show: { declined_on: on, decline_reason: reason },
    summary: 'Declined: ' + serviceLabel_(s) + ', ' + inr_(b.amount_inr) + ' for ' + b.period_start + ' to ' + b.period_end + (reason ? ' (' + reason + ')' : '') + '. The contract ends' + (before ? ' on ' + end : '') + (endClient ? ' and the client is marked Ended' : ''),
    apply: function (actor, channel) {
      drop.forEach(function (x) { closePeriod_(actor, x, on, reason, channel); });
      var next = addDays_(end, 1); if (b.period_start > next) next = b.period_start;
      updateAs_(actor, 'Services', s.service_id, { end_date: end, next_due_date: next, status: over ? 'Ended' : s.status }, channel);
      setEndClient_(s, endClient);
      finishClients_(channel);
      return { declined: drop.map(function (x) { return x.billing_id; }), service: clean_(findRow_('Services', s.service_id)) };
    } };
}

function planEndService_(s, p) {
  if (s.status === 'Ended') fail_('bad_value', s.service_id + ' has already ended');
  var end = dateParam_('end_date', p.end_date, today_());
  if (end < s.start_date) fail_('bad_value', 'The last day is before the contract started (' + s.start_date + ')');
  var drop = livePeriods_(s.service_id).filter(function (x) { return x.period_start > end; });
  var paid = drop.filter(function (x) { return Number(x.received_inr) > 0; }).pop();
  if (paid) fail_('bad_value', inr_(paid.received_inr) + ' is already received for the period from ' + paid.period_start + ', so the last day must be on or after that date');
  var reason = String(p.reason || '').trim(), endClient = yes_(p.end_client);
  return { params: { end_date: end, reason: reason, end_client: endClient }, show: { end_date: end },
    summary: 'End contract: ' + serviceLabel_(s) + ', last day ' + end + (reason ? ' (' + reason + ')' : '') + (endClient ? ', and mark the client Ended' : ''),
    apply: function (actor, channel) {
      drop.forEach(function (x) { closePeriod_(actor, x, today_(), reason || 'Contract ended on ' + end, channel); });
      updateAs_(actor, 'Services', s.service_id, { end_date: end, next_due_date: drop.length ? drop[0].period_start : s.next_due_date }, channel);
      setEndClient_(s, endClient);
      generateBilling_(today_(), s.service_id);
      endFinished_(today_(), channel);
      return { declined: drop.map(function (x) { return x.billing_id; }), service: clean_(findRow_('Services', s.service_id)) };
    } };
}

function planRestart_(s, p) {
  if (s.status !== 'Ended' && !s.end_date) fail_('bad_value', s.service_id + ' is still running');
  var last = livePeriods_(s.service_id).pop(), start = dateParam_('start_date', p.start_date, today_());
  if (start < s.start_date) fail_('bad_value', 'The restart is before the contract first started (' + s.start_date + ')');
  if (last && start <= last.period_end) fail_('bad_value', 'The last period runs to ' + last.period_end + '; pick a later date');
  return { params: { start_date: start }, show: { start_date: start }, summary: 'Restart: ' + serviceLabel_(s) + ' from ' + start,
    apply: function (actor, channel) {
      setEndClient_(s, false);
      var c = clientById_(s.client_id);
      if (c && c.status !== 'Active') updateAs_(actor, 'Clients', c.client_id, { status: 'Active' }, channel);
      updateAs_(actor, 'Services', s.service_id, { status: 'Active', end_date: '', next_due_date: start }, channel);
      generateBilling_(today_(), s.service_id);
      return { service: clean_(findRow_('Services', s.service_id)) };
    } };
}

// Marks services Ended once their last day has passed, then their clients where that was asked for.
function endFinished_(t, channel) {
  readRows_('Services').forEach(function (s) {
    if (s.status !== 'Ended' && s.end_date && s.end_date < t) systemUpdate_('Services', s.service_id, { status: 'Ended' }, channel);
  });
  finishClients_(channel);
}

function finishClients_(channel) {
  Object.keys(props_().getProperties()).forEach(function (k) {
    if (k.indexOf('endclient_') !== 0) return;
    var id = k.slice(10);
    if (readRows_('Services').some(function (s) { return s.client_id === id && s.status !== 'Ended'; })) return;
    props_().deleteProperty(k);
    systemUpdate_('Clients', id, { status: 'Ended' }, channel);
  });
}

var CONTRACT_OPS = {
  edit_period: { table: 'Billing periods', id: 'billing_id', plan: planEditPeriod_ },
  decline_period: { table: 'Billing periods', id: 'billing_id', plan: planDecline_ },
  end_service: { table: 'Services', id: 'service_id', plan: planEndService_ },
  restart_service: { table: 'Services', id: 'service_id', plan: planRestart_ }
};

function contractAction_(name) {
  return function (actor, p) {
    needMoney_(actor);
    var op = CONTRACT_OPS[name];
    return withLock_(function () {
      var row = findRow_(op.table, p[op.id]);
      if (!row || (!isAdmin_(actor) && !ownsClient_(actor, row.client_id))) fail_('not_found', op.table + ' ' + p[op.id] + ' not found');
      var plan = op.plan(row, p);
      if (plan.nothing) return { unchanged: true };
      if (isAdmin_(actor)) return plan.apply(actor, p._channel);
      var proposed = JSON.parse(JSON.stringify(plan.show));
      proposed._op = name; proposed._params = plan.params;
      return requestResult_(makeRequest_(actor, op.table, 'Update', p[op.id], proposed, plan.summary, p._channel));
    });
  };
}

// An approved request is planned again, since things may have changed while it waited.
function applyContractRequest_(actor, cr, proposed, channel) {
  var op = CONTRACT_OPS[proposed._op], row = op && findRow_(op.table, cr.record_id);
  if (!row) fail_('not_found', cr.table + ' ' + cr.record_id + ' no longer exists');
  op.plan(row, proposed._params || {}).apply(actor, channel);
  return findRow_(op.table, cr.record_id);
}

/* ---------- meetings: booked by the telecaller, held by a salesperson or Admin, closed into clients ---------- */

var MEETING_MINUTES_DEFAULT = 60;

function minutesOf_(hhmm) { return Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5)); }

// A salesperson sees the meetings they hold or booked; Admin and Telecaller see the whole calendar.
function meetingVisible_(actor, r) {
  if (isAdmin_(actor) || isTele_(actor)) return true;
  return isSales_(actor) && (r.salesperson === actor.member_id || r.scheduled_by === actor.member_id);
}

function checkMeeting_(before, rec) {
  if (!rec.name) fail_('bad_value', 'Say who the meeting is with (name)');
  if (!rec.date || !rec.time) fail_('bad_value', 'A meeting needs a date and a time');
  if (!rec.salesperson) fail_('bad_value', 'Pick who takes the meeting');
  var mins = Number(rec.duration_min);
  if (!(mins >= 5 && mins <= 600)) fail_('bad_value', 'duration_min must be between 5 and 600');
  var was = before ? before.status : '';
  // closing makes a client, so it only happens through close_meeting
  if (was !== rec.status && (was === 'Closed' || rec.status === 'Closed'))
    fail_('bad_value', was === 'Closed' ? 'This meeting is closed and its client is on the dashboard' : 'Use close_meeting to close a meeting into a client');
  if (!before || before.salesperson !== rec.salesperson) {
    var m = memberById_(rec.salesperson), role = m && normRole_(m.role);
    if (!m || m.active !== 'Yes' || (role !== ROLES.ADMIN && role !== ROLES.SALES)) fail_('bad_value', 'Meetings are taken by an active Salesperson or Admin');
  }
  var moved = !before || ['date', 'time', 'duration_min', 'salesperson', 'status'].some(function (k) { return String(before[k]) !== String(rec[k]); });
  if (rec.status !== 'Scheduled' || !moved) return;
  var from = minutesOf_(rec.time), to = from + mins;
  var clash = readRows_('Meetings').filter(function (x) {
    if (x.status !== 'Scheduled' || x.meeting_id === rec.meeting_id || x.salesperson !== rec.salesperson || x.date !== rec.date) return false;
    var a = minutesOf_(x.time);
    return a < to && from < a + (Number(x.duration_min) || MEETING_MINUTES_DEFAULT);
  })[0];
  if (clash) fail_('busy_slot', memberById_(rec.salesperson).name + ' already has a meeting at ' + clash.time + ' for ' + clash.duration_min + ' min with ' + clash.name);
}

// Booking needs no approval: no money or client record is involved yet.
function createMeeting_(actor, rec, channel) {
  if (!isAdmin_(actor)) {
    if (isSales_(actor) && rec.salesperson !== actor.member_id) fail_('forbidden', 'You can book meetings for yourself only');
    if (isTele_(actor) && rec.date + ' ' + rec.time < nowIso_().slice(0, 16).replace('T', ' ')) fail_('bad_value', 'That time has already passed');
    rec.status = 'Scheduled'; rec.outcome = '';
    checkMeeting_(null, rec); // again, now that it counts as Scheduled
  }
  rec.client_id = ''; rec.scheduled_by = actor.member_id;
  return viewOf_(actor, 'Meetings', commitCreate_(actor, 'Meetings', rec, channel));
}

function checkMeetingChange_(actor, before, changed) {
  if (changed.client_id !== undefined || changed.scheduled_by !== undefined) fail_('forbidden', 'client_id and scheduled_by are set by the system');
  if (isAdmin_(actor)) return;
  if (!isSales_(actor) || before.salesperson !== actor.member_id) fail_('forbidden', 'Only the person taking the meeting or an Admin can change it');
  if (changed.salesperson !== undefined) fail_('forbidden', 'Only an Admin can hand a meeting to someone else');
}

function pingMeeting_(before, after, actor) {
  if (after.salesperson === actor.member_id || after.status !== 'Scheduled') return;
  if (before && before.date === after.date && before.time === after.time && before.salesperson === after.salesperson) return;
  try {
    var m = memberById_(after.salesperson);
    if (m && m.telegram_id && m.active === 'Yes') tgSend_(m.telegram_id, (before ? 'Meeting moved: ' : 'New meeting: ') + after.name + ', ' + after.date + ' at ' + after.time +
      (after.place ? ', ' + after.place : '') + (after.phone ? ', ' + after.phone : '') + ' [' + after.meeting_id + ']');
  } catch (e) { console.warn('meeting ping failed: ' + e); }
}

// One month of the calendar, as full weeks from Monday.
function apiMeetings_(actor, p) {
  if (!canRead_(actor, 'Meetings')) fail_('forbidden', 'Your role cannot see meetings');
  var m = p.month || curMonth_();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m)) fail_('bad_value', 'month must look like 2026-12');
  var first = m + '-01', dow = (new Date(first + 'T12:00:00Z').getUTCDay() + 6) % 7;
  var from = addDays_(first, -dow), to = addDays_(from, 41), team = {};
  readRows_('Team').forEach(function (x) { team[x.member_id] = x.name; });
  var rows = readRows_('Meetings').filter(function (r) { return r.date >= from && r.date <= to && meetingVisible_(actor, r); })
    .sort(function (a, b) { return (a.date + a.time).localeCompare(b.date + b.time); })
    .map(function (r) {
      var o = viewOf_(actor, 'Meetings', r);
      o.salesperson_name = team[r.salesperson] || ''; o.scheduled_by_name = team[r.scheduled_by] || '';
      return o;
    });
  return { month: m, from: from, to: to, today: today_(), rows: rows };
}

// The client said yes: adds the client (a salesperson's waits for approval, as always) and links the meeting to it.
function apiCloseMeeting_(actor, p) {
  if (!seesMoney_(actor)) fail_('forbidden', 'Your role cannot close a meeting');
  return withLock_(function () {
    var mt = findRow_('Meetings', p.meeting_id);
    if (!mt || !meetingVisible_(actor, mt)) fail_('not_found', 'Meeting ' + p.meeting_id + ' not found');
    checkMeetingChange_(actor, mt, {});
    if (mt.status === 'Closed') fail_('already_closed', p.meeting_id + ' is already closed as ' + mt.client_id);
    var rec = { name: mt.name, phone: mt.phone, contact_name: mt.contact_name, city: mt.city, salesperson: mt.salesperson };
    for (var k in (p.record || {})) rec[k] = p.record[k];
    var client = createLocked_(actor, { table: 'Clients', record: rec, _channel: p._channel });
    var ch = { status: 'Closed', client_id: client.client_id };
    if (p.outcome) ch.outcome = String(p.outcome).trim();
    updateAs_(actor, 'Meetings', mt.meeting_id, ch, p._channel);
    return client;
  });
}

// The client made from a meeting was rejected or deleted: the meeting can be closed again.
function reopenMeetings_(clientId, channel) {
  readRows_('Meetings').forEach(function (r) {
    if (r.client_id === clientId) systemUpdate_('Meetings', r.meeting_id, { status: 'Scheduled', client_id: '' }, channel);
  });
}

/* ---------- screen data: one call per screen, already cut to the caller's role ---------- */

function curMonth_() { return today_().slice(0, 7); }
function yearMonths_(y) { var out = []; for (var i = 1; i <= 12; i++) out.push(y + '-' + ('0' + i).slice(-2)); return out; }
function sum_(arr, f) { return arr.reduce(function (s, x) { return s + (Number(typeof f === 'function' ? f(x) : x[f]) || 0); }, 0); }
function needMoney_(actor) { if (!seesMoney_(actor)) fail_('forbidden', 'Your role cannot see fees'); }
function needAdmin_(actor) { if (!isAdmin_(actor)) fail_('forbidden', 'Only an Admin can see this'); }

// Everything a screen needs, limited to the clients the caller may see.
// "live" clients (approved) count in totals; a salesperson's new client waits outside them until approved.
function data_(actor) {
  var vis = visibleClientIds_(actor), live = {}, team = {};
  Object.keys(vis).forEach(function (id) { if (vis[id].approval !== 'Awaiting' && vis[id].approval !== 'Rejected') live[id] = vis[id]; });
  readRows_('Team').forEach(function (m) { team[m.member_id] = m.name; });
  var D = { t: today_(), vis: vis, live: live, team: team, tasks: readRows_('Tasks').filter(function (x) { return !x.client_id || vis[x.client_id]; }) };
  if (seesMoney_(actor)) {
    D.services = readRows_('Services').filter(function (x) { return vis[x.client_id]; });
    D.billing = readRows_('Billing periods').filter(function (x) { return vis[x.client_id]; });
    D.payments = readRows_('Payments').filter(function (x) { return vis[x.client_id]; });
  }
  if (isAdmin_(actor)) { D.costs = readRows_('Costs'); D.rates = readRows_('Cost rates'); }
  return D;
}

function billingView_(D, b) {
  var c = D.vis[b.client_id] || {}, ix = billingIndex_(D), s = ix.services[b.service_id] || {};
  return { billing_id: b.billing_id, client_id: b.client_id, client_name: c.name || b.client_id, phone: c.phone || '', salesperson: D.team[c.salesperson] || '',
    service_id: b.service_id, service: s.service || '', campaign: s.campaign || '', contract_type: s.contract_type || '',
    period_start: b.period_start, period_end: b.period_end, due_date: b.due_date, amount_inr: Number(b.amount_inr) || 0,
    received_inr: Number(b.received_inr) || 0, balance_inr: closed_(b) ? 0 : balance_(b), status: billingStatus_(b, D.t),
    stage: billingStage_(b, D.t), invoice_no: b.invoice_no || '', invoice_date: b.invoice_date || '',
    declined_on: b.declined_on || '', decline_reason: b.decline_reason || '', delivery_by: deadlineOf_(D, b.billing_id),
    can_decline: !closed_(b) && !(ix.paidTo[b.service_id] >= b.period_start),
    last_service: !!s.service_id && lastService_(D.services, s) };
}

// Lookups shared by every period on a screen: services by ID, and the latest period with money received.
function billingIndex_(D) {
  if (D.index) return D.index;
  D.index = { services: {}, paidTo: {} };
  (D.services || []).forEach(function (s) { D.index.services[s.service_id] = s; });
  D.billing.forEach(function (b) {
    if (!closed_(b) && Number(b.received_inr) > 0 && !(D.index.paidTo[b.service_id] >= b.period_start)) D.index.paidTo[b.service_id] = b.period_start;
  });
  return D.index;
}

// Delivery deadline of the task a billing period created.
function deadlineOf_(D, billingId) {
  if (!D.deadlines) { D.deadlines = {}; D.tasks.forEach(function (x) { if (x.billing_id && x.status !== 'Archived') D.deadlines[x.billing_id] = x.end_date || ''; }); }
  return D.deadlines[billingId] || '';
}

function taskView_(D, x) {
  var pk = Number(x.package_qty) || 0, dv = Number(x.delivered_qty) || 0, c = D.vis[x.client_id] || {};
  return { task_id: x.task_id, client_id: x.client_id, client_name: c.name || '', service_id: x.service_id, type: x.type, title: x.title,
    package_qty: pk, delivered_qty: dv, pending_qty: Math.max(pk - dv, 0), start_date: x.start_date, end_date: x.end_date,
    assigned_to: x.assigned_to, assigned_name: D.team[x.assigned_to] || '', status: x.status, link: x.link,
    overdue: x.status === 'Open' && !!x.end_date && x.end_date < D.t && pk > dv };
}

function collectedIn_(D, prefix) { return sum_(D.payments.filter(function (p) { return D.live[p.client_id] && String(p.date).indexOf(prefix) === 0; }), 'amount_inr'); }
// Delivery costs: delivered units x the cost rate for that service, counted in the month the task's period starts.
function deliveryTasks_(D, m, clientId) {
  return D.tasks.filter(function (x) { return x.client_id && D.live[x.client_id] && (!clientId || x.client_id === clientId) && x.status !== 'Archived' &&
    (!m || String(x.start_date).slice(0, m.length) === m) && (Number(x.delivered_qty) || 0) > 0; });
}
function deliveryIn_(D, m, clientId) { return sum_(deliveryTasks_(D, m, clientId), function (x) { return taskCost_(x, D.rates); }); }
function deliveryLine_(D, x) {
  var r = rateFor_(D.rates, x.type, x.start_date || D.t), c = D.vis[x.client_id] || {}, s = (D.services || []).filter(function (v) { return v.service_id === x.service_id; })[0] || {};
  return { task_id: x.task_id, client_id: x.client_id, client_name: c.name || '', service: x.type, campaign: s.campaign || '', title: x.title,
    month: String(x.start_date).slice(0, 7), units: Number(x.delivered_qty) || 0, unit: r ? r.unit : (s.unit || ''), rate: r ? Number(r.cost_inr) || 0 : null,
    amount: taskCost_(x, D.rates), paid_to: r ? (D.team[r.paid_to] || r.paid_to || '') : '' };
}
function otherCostsIn_(D, m) { return sum_(D.costs, function (c) { return costInMonth_(c, m); }); }
function costsIn_(D, m) { return otherCostsIn_(D, m) + deliveryIn_(D, m); }
function openBilling_(D) { return D.billing.filter(function (b) { return D.live[b.client_id] && !closed_(b) && balance_(b) > 0; }); }

/* ---------- Home ---------- */

function apiDashboard_(actor, p) {
  var D = data_(actor), t = D.t, m = curMonth_(), y = String(p.year || t.slice(0, 4)), ly = String(Number(y) - 1);
  var tasks = D.tasks.filter(function (x) { return x.status === 'Open' && (!x.client_id || D.live[x.client_id]); }).map(function (x) { return taskView_(D, x); });
  var week = addDays_(t, 7);
  var taskBlock = {
    open: tasks.length, overdue: tasks.filter(function (x) { return x.overdue; }),
    due_this_week: tasks.filter(function (x) { return !x.overdue && x.end_date && x.end_date <= week; }),
    pending_units: sum_(tasks, 'pending_qty')
  };
  if (!seesMoney_(actor)) return { role: actor.role, today: t, tasks: taskBlock };

  var through = y === t.slice(0, 4) ? m.slice(5) : '12';
  var monthsY = yearMonths_(y).map(function (mm) { return { month: mm, collected: collectedIn_(D, mm) }; });
  var monthsLY = yearMonths_(ly).map(function (mm) { return { month: mm, collected: collectedIn_(D, mm) }; });
  var ytd = sum_(monthsY.filter(function (x) { return x.month.slice(5) <= through; }), 'collected');
  var lytd = sum_(monthsLY.filter(function (x) { return x.month.slice(5) <= through; }), 'collected');

  var mv = {}; D.services.forEach(function (s) { if (s.status === 'Active' && D.live[s.client_id]) mv[s.client_id] = (mv[s.client_id] || 0) + serviceMonthly_(s); });
  var clientRows = Object.keys(D.live).filter(function (id) { return D.live[id].status === 'Active'; }).map(function (id) {
    var c = D.live[id];
    return { client_id: id, name: c.name, salesperson: c.salesperson, salesperson_name: D.team[c.salesperson] || '', monthly_value: mv[id] || 0,
      anchor: isAnchor_(mv[id]), collected_ytd: sum_(D.payments.filter(function (p) { return p.client_id === id && String(p.date).slice(0, 4) === y; }), 'amount_inr'),
      collected_month: sum_(D.payments.filter(function (p) { return p.client_id === id && String(p.date).slice(0, 7) === m; }), 'amount_inr') };
  }).sort(function (a, b) { return b.monthly_value - a.monthly_value; });
  var group = function (anchor) {
    var g = clientRows.filter(function (c) { return c.anchor === anchor; });
    return { count: g.length, monthly_value: sum_(g, 'monthly_value'), collected_ytd: sum_(g, 'collected_ytd'), collected_month: sum_(g, 'collected_month') };
  };

  var open = openBilling_(D).map(function (b) { return billingView_(D, b); });
  var renewals = open.filter(function (b) { return b.due_date >= t && b.due_date <= week; });
  D.services.forEach(function (s) {
    if (s.status === 'Active' && s.end_date && s.end_date >= t && s.end_date <= week && D.live[s.client_id])
      renewals.push({ client_id: s.client_id, client_name: D.live[s.client_id].name, service: s.service, campaign: s.campaign, contract_ends: s.end_date, service_id: s.service_id });
  });
  var pendingCr = readRows_('Change requests').filter(function (r) { return r.status === 'Pending' && (isAdmin_(actor) || r.requested_by === actor.member_id); }).length;

  var out = {
    role: actor.role, today: t, year: y, month: m,
    year_tracker: { collected: ytd, previous_year_same_period: lytd, previous_year_total: sum_(monthsLY, 'collected'), months: monthsY, previous_months: monthsLY },
    month_tracker: { collected: collectedIn_(D, m), previous_month: collectedIn_(D, monthAdd_(m, -1)), month: m, previous: monthAdd_(m, -1) },
    anchors: clientRows.filter(function (c) { return c.anchor; }),
    split: { anchor: group(true), regular: group(false), threshold: ANCHOR_MONTHLY_INR },
    attention: { overdue_fees: open.filter(function (b) { return b.stage === 'Overdue' || b.stage === 'Past overdue'; }), renewals: renewals,
      overdue_tasks: taskBlock.overdue, approvals_pending: pendingCr },
    tasks: taskBlock
  };
  if (isAdmin_(actor)) {
    var by = {};
    clientRows.forEach(function (c) {
      var k = c.salesperson || '-', r = by[k] = by[k] || { member_id: c.salesperson, name: c.salesperson_name || 'Not set', clients: 0, monthly_value: 0, collected_ytd: 0, balance_due: 0 };
      r.clients++; r.monthly_value += c.monthly_value; r.collected_ytd += c.collected_ytd;
    });
    open.forEach(function (b) { var c = D.live[b.client_id]; var k = c.salesperson || '-'; if (by[k]) by[k].balance_due += b.balance_inr; });
    out.by_salesperson = Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.collected_ytd - a.collected_ytd; });
    var costYtd = sum_(yearMonths_(y).filter(function (mm) { return mm.slice(5) <= through; }), function (mm) { return costsIn_(D, mm); });
    out.profit = { month_costs: costsIn_(D, m), month_profit: out.month_tracker.collected - costsIn_(D, m), year_costs: costYtd, year_profit: ytd - costYtd };
  }
  return out;
}

/* ---------- Fees ---------- */

function apiFees_(actor, p) {
  needMoney_(actor);
  var D = data_(actor), m = p.month || curMonth_();
  if (!/^\d{4}-\d{2}$/.test(m)) fail_('bad_value', 'month must look like 2026-12');
  var rows = [], tot = { billed: 0, collected: collectedIn_(D, m), pending: 0, overdue: 0, past_overdue: 0, collected_year: collectedIn_(D, m.slice(0, 4)) };
  D.billing.forEach(function (b) {
    if (!D.live[b.client_id] || closed_(b)) return;
    var dm = b.due_date.slice(0, 7), v;
    if (dm === m) {
      v = billingView_(D, b); v.group = 'This month'; tot.billed += v.amount_inr;
      if (v.balance_inr) { if (v.stage === 'Overdue' || v.stage === 'Past overdue') tot.overdue += v.balance_inr; else tot.pending += v.balance_inr; }
      rows.push(v);
    } else if (dm < m && balance_(b) > 0) {
      v = billingView_(D, b); v.group = 'Carried forward'; tot.past_overdue += v.balance_inr; rows.push(v);
    }
  });
  var order = { 'Past overdue': 0, Overdue: 1, 'Partly paid': 2, Pending: 3, Upcoming: 4, Received: 5 };
  rows.sort(function (a, b) { return (order[a.status] - order[b.status]) || a.due_date.localeCompare(b.due_date); });
  var pays = D.payments.filter(function (x) { return D.live[x.client_id] && String(x.date).slice(0, 7) === m; })
    .map(function (x) { var o = clean_(x); o.client_name = (D.vis[x.client_id] || {}).name || ''; return o; });
  return { month: m, totals: tot, rows: rows, payments: pays, grace_days: graceDays_() };
}

function apiRecordPayment_(actor, p) {
  needMoney_(actor);
  return apiCreate_(actor, { table: 'Payments', _channel: p._channel, record: { billing_id: p.billing_id, amount_inr: p.amount_inr, date: p.date, method: p.method, note: p.note } });
}

/* ---------- Costs and calendar (money totals) ---------- */

function apiCosts_(actor, p) {
  needAdmin_(actor);
  var D = data_(actor), m = p.month || curMonth_(), y = m.slice(0, 4), through = y === curMonth_().slice(0, 4) ? curMonth_() : y + '-12';
  var ytdMonths = yearMonths_(y).filter(function (mm) { return mm <= through; });
  var rows = D.costs.map(function (c) {
    var o = clean_(c); o.this_month = costInMonth_(c, m); o.client_name = c.client_id ? ((D.vis[c.client_id] || {}).name || '') : '';
    o.monthly_share = c.billing_cycle === 'Yearly' ? Math.round((Number(c.amount_inr) || 0) / 12) : null; return o;
  }).sort(function (a, b) { return b.this_month - a.this_month || String(b.bill_date).localeCompare(String(a.bill_date)); });
  var byCat = {};
  rows.forEach(function (r) { if (r.this_month) byCat[r.category] = (byCat[r.category] || 0) + r.this_month; });
  // Delivery costs from cost rates, one line per client and service for the month
  var lines = deliveryTasks_(D, m).map(function (x) { return deliveryLine_(D, x); }), grp = {};
  lines.forEach(function (l) {
    var k = l.client_id + '|' + l.service + '|' + l.rate, g = grp[k] = grp[k] || { client_id: l.client_id, client_name: l.client_name, service: l.service, unit: l.unit, rate: l.rate, units: 0, amount: 0, paid_to: l.paid_to };
    g.units += l.units; g.amount += l.amount;
  });
  var delivery = Object.keys(grp).map(function (k) { return grp[k]; }).sort(function (a, b) { return b.amount - a.amount || a.client_name.localeCompare(b.client_name); });
  var delM = sum_(delivery, 'amount');
  if (delM) byCat['Delivery'] = (byCat['Delivery'] || 0) + delM;
  var missing = {}; delivery.forEach(function (g) { if (g.rate === null) missing[g.service] = 1; });
  var collM = collectedIn_(D, m), costM = costsIn_(D, m);
  var collY = sum_(ytdMonths, function (mm) { return collectedIn_(D, mm); }), costY = sum_(ytdMonths, function (mm) { return costsIn_(D, mm); });
  return { month: m, year: y, through: through,
    totals: { month_costs: costM, year_costs: costY, month_collected: collM, year_collected: collY, month_profit: collM - costM, year_profit: collY - costY,
      month_delivery: delM, year_delivery: sum_(ytdMonths, function (mm) { return deliveryIn_(D, mm); }) },
    delivery: delivery, missing_rates: Object.keys(missing),
    by_category: Object.keys(byCat).map(function (k) { return { category: k, amount: byCat[k] }; }).sort(function (a, b) { return b.amount - a.amount; }),
    rows: rows, rates: D.rates.map(clean_) };
}

function apiCalendar_(actor, p) {
  needMoney_(actor);
  var D = data_(actor), y = String(p.year || today_().slice(0, 4));
  var months = yearMonths_(y).map(function (mm) {
    var o = { month: mm, collected: collectedIn_(D, mm),
      billed: sum_(D.billing.filter(function (b) { return D.live[b.client_id] && !closed_(b) && b.due_date.slice(0, 7) === mm; }), 'amount_inr') };
    if (isAdmin_(actor)) { o.delivery = deliveryIn_(D, mm); o.costs = otherCostsIn_(D, mm) + o.delivery; o.profit = o.collected - o.costs; }
    return o;
  });
  var tot = { collected: sum_(months, 'collected'), billed: sum_(months, 'billed') };
  if (isAdmin_(actor)) { tot.costs = sum_(months, 'costs'); tot.profit = tot.collected - tot.costs; }
  return { year: y, current_month: curMonth_(), months: months, totals: tot };
}

/* ---------- Clients ---------- */

var STAGE_RANK = { 'Past overdue': 4, Overdue: 3, Pending: 2, Upcoming: 1 };

function apiClients_(actor, p) {
  var D = data_(actor);
  var rows = Object.keys(D.vis).map(function (id) {
    var c = D.vis[id];
    if (!seesMoney_(actor)) return { client_id: id, name: c.name, status: c.status, city: c.city };
    var svcs = D.services.filter(function (s) { return s.client_id === id; });
    var mv = sum_(svcs.filter(function (s) { return s.status === 'Active'; }), serviceMonthly_);
    var open = D.billing.filter(function (b) { return b.client_id === id && !closed_(b) && balance_(b) > 0; });
    var worst = '', due = 0;
    open.forEach(function (b) { var st = billingStage_(b, D.t); due += balance_(b); if ((STAGE_RANK[st] || 0) > (STAGE_RANK[worst] || 0)) worst = st; });
    var next = svcs.filter(function (s) { return s.status === 'Active' && !(s.end_date && s.next_due_date > s.end_date); }).map(function (s) { return s.next_due_date; }).sort()[0] || '';
    var o = clean_(c);
    o.salesperson_name = D.team[c.salesperson] || ''; o.monthly_value = mv; o.anchor = isAnchor_(mv);
    o.services = svcs.filter(function (s) { return s.status === 'Active'; }).map(function (s) { return s.service + (s.campaign ? ' (' + s.campaign + ')' : ''); });
    o.balance_due = due; o.payment_state = worst || (svcs.length ? 'Paid up' : 'No services'); o.next_due_date = next;
    o.open_tasks = D.tasks.filter(function (x) { return x.client_id === id && x.status === 'Open'; }).length;
    return o;
  }).sort(function (a, b) { return (b.monthly_value || 0) - (a.monthly_value || 0) || String(a.name).localeCompare(String(b.name)); });
  return { count: rows.length, rows: rows };
}

function apiClient_(actor, p) {
  var D = data_(actor), c = D.vis[p.client_id];
  if (!c) fail_('not_found', 'Client ' + p.client_id + ' not found');
  var out = { client: viewOf_(actor, 'Clients', c),
    tasks: D.tasks.filter(function (x) { return x.client_id === c.client_id && x.status !== 'Archived'; }).map(function (x) { return taskView_(D, x); })
      .sort(function (a, b) { return String(b.start_date).localeCompare(String(a.start_date)); }),
    reminders: readRows_('Reminders').filter(function (r) { return r.client_id === c.client_id && r.status !== 'Archived' && (isAdmin_(actor) || r.owner === actor.member_id || isSales_(actor)); }).map(clean_) };
  if (!seesMoney_(actor)) return out;
  out.client.salesperson_name = D.team[c.salesperson] || '';
  out.services = D.services.filter(function (s) { return s.client_id === c.client_id; }).map(function (s) { var o = clean_(s); o.monthly_value = serviceMonthly_(s); o.last_service = lastService_(D.services, s); return o; });
  out.monthly_value = sum_(out.services.filter(function (s) { return s.status === 'Active'; }), 'monthly_value');
  out.anchor = isAnchor_(out.monthly_value);
  out.billing = D.billing.filter(function (b) { return b.client_id === c.client_id; }).map(function (b) { return billingView_(D, b); })
    .sort(function (a, b) { return b.due_date.localeCompare(a.due_date); });
  out.payments = D.payments.filter(function (x) { return x.client_id === c.client_id; }).map(clean_).sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
  out.balance_due = sum_(out.billing, 'balance_inr');
  out.requests = readRows_('Change requests').filter(function (r) {
    if (r.status !== 'Pending' || (!isAdmin_(actor) && r.requested_by !== actor.member_id)) return false;
    if (r.record_id === c.client_id) return true;
    try { var pr = JSON.parse(r.proposed || '{}'); if (pr.client_id === c.client_id) return true; } catch (e) {}
    var rec = r.record_id && r.table !== 'Clients' ? findRow_(r.table, r.record_id) : null;
    return !!rec && clientIdOf_(r.table, rec) === c.client_id;
  }).map(function (r) { var o = clean_(r); o.proposed = JSON.parse(r.proposed || '{}'); return o; });
  if (isAdmin_(actor)) {
    var y = D.t.slice(0, 4);
    var dl = D.tasks.filter(function (x) { return x.client_id === c.client_id && x.status !== 'Archived' && (Number(x.delivered_qty) || 0) > 0; }).map(function (x) { return deliveryLine_(D, x); })
      .sort(function (a, b) { return b.month.localeCompare(a.month) || a.service.localeCompare(b.service); });
    var delY = sum_(dl.filter(function (l) { return l.month.slice(0, 4) === y; }), 'amount');
    var direct = sum_(D.costs.filter(function (x) { return x.client_id === c.client_id; }), function (x) { return sum_(yearMonths_(y), function (mm) { return mm <= curMonth_() ? costInMonth_(x, mm) : 0; }); });
    var cost = delY + direct;
    out.delivery_costs = { lines: dl, year: delY, all_time: sum_(dl, 'amount'), direct_year: direct };
    var coll = sum_(out.payments.filter(function (x) { return String(x.date).slice(0, 4) === y; }), 'amount_inr');
    out.margin = { year: y, collected: coll, delivery_cost: cost, delivery_only: delY, direct_costs: direct, margin: coll - cost, margin_pct: coll ? Math.round((coll - cost) / coll * 100) : null };
  }
  return out;
}

/* ---------- Tasks ---------- */

function apiTasks_(actor, p) {
  var D = data_(actor);
  var rows = D.tasks.filter(function (x) { return (p.include_done ? x.status !== 'Archived' : x.status === 'Open') && (!x.client_id || D.vis[x.client_id]); })
    .map(function (x) { return taskView_(D, x); })
    .sort(function (a, b) { return (b.overdue - a.overdue) || String(a.end_date || '9').localeCompare(String(b.end_date || '9')); });
  return { today: D.t, count: rows.length, rows: rows, team: Object.keys(D.team).map(function (k) { return { member_id: k, name: D.team[k] }; }) };
}

// "+1 delivered" and setting the delivered count directly.
function apiDeliver_(actor, p) {
  var x = findRow_('Tasks', p.task_id);
  if (!x) fail_('not_found', 'Task ' + p.task_id + ' not found');
  var n = p.delivered_qty !== undefined && p.delivered_qty !== '' ? Number(p.delivered_qty) : (Number(x.delivered_qty) || 0) + (Number(p.add) || 1);
  return apiUpdate_(actor, { table: 'Tasks', id: p.task_id, changes: { delivered_qty: n }, _channel: p._channel });
}

/* ---------- morning brief data ---------- */

function apiSummary_(actor, p) {
  var D = data_(actor), t = D.t, week = addDays_(t, 7);
  var mine = function (x) { return isAdmin_(actor) || isSales_(actor) || x.assigned_to === actor.member_id || !x.assigned_to; };
  var tasks = D.tasks.filter(function (x) { return x.status === 'Open' && (!x.client_id || D.live[x.client_id]) && mine(x); }).map(function (x) { return taskView_(D, x); });
  var out = {
    today: t, role: actor.role,
    overdue_tasks: tasks.filter(function (x) { return x.overdue; }),
    tasks_due_this_week: tasks.filter(function (x) { return !x.overdue && x.end_date && x.end_date <= week; }),
    reminders: readRows_('Reminders').filter(function (r) {
      return (r.status === 'Open' || r.status === 'Snoozed') && r.due_date && r.due_date <= week && (isAdmin_(actor) || r.owner === actor.member_id);
    }).map(function (r) { var o = clean_(r); o.client_name = (D.vis[r.client_id] || {}).name || ''; return o; })
  };
  if (canRead_(actor, 'Meetings')) out.meetings_today = readRows_('Meetings').filter(function (r) { return r.date === t && r.status === 'Scheduled' && meetingVisible_(actor, r); })
    .sort(function (a, b) { return a.time.localeCompare(b.time); }).map(function (r) { return viewOf_(actor, 'Meetings', r); });
  if (seesMoney_(actor)) {
    var open = openBilling_(D).map(function (b) { return billingView_(D, b); });
    out.renewals = open.filter(function (b) { return b.due_date >= t && b.due_date <= week; });
    out.overdue_fees = open.filter(function (b) { return b.stage === 'Overdue' || b.stage === 'Past overdue'; });
    out.due_today = open.filter(function (b) { return b.due_date === t; });
    out.approvals_pending = readRows_('Change requests').filter(function (r) { return r.status === 'Pending' && (isAdmin_(actor) || r.requested_by === actor.member_id); }).length;
    out.active_clients = Object.keys(D.live).filter(function (id) { return D.live[id].status === 'Active'; }).length;
  }
  return out;
}

/* ---------- access keys (Admin only) ---------- */

function newKey_() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); }

function apiCreateKey_(actor, p) {
  needAdmin_(actor);
  var m = memberById_(p.member_id);
  if (!m) fail_('not_found', 'No team member ' + p.member_id);
  var key = newKey_();
  props_().setProperty('key_' + sha256_(key), JSON.stringify({ member_id: m.member_id, label: p.label || m.name, created: nowIso_(), tail: key.slice(-6) }));
  log_(actor, p._channel, 'create_key', 'Team', m.member_id, null, { label: p.label || m.name });
  var app = prop_('APP_URL');
  return { member_id: m.member_id, key: key, sign_in_link: app ? app + (app.indexOf('?') < 0 ? '?' : '&') + 'k=' + key : '', note: 'Shown once. Send it privately.' };
}

function apiListKeys_(actor) {
  needAdmin_(actor);
  var all = props_().getProperties(), out = [];
  for (var k in all) if (k.indexOf('key_') === 0) {
    var v = JSON.parse(all[k]);
    out.push({ key_id: k.slice(4, 16), member_id: v.member_id, label: v.label, created: v.created, ends_with: v.tail });
  }
  return out;
}

function apiRevokeKey_(actor, p) {
  needAdmin_(actor);
  var all = props_().getProperties(), gone = 0;
  for (var k in all) if (k.indexOf('key_' + p.key_id) === 0 && p.key_id && p.key_id.length >= 8) { props_().deleteProperty(k); gone++; }
  if (!gone) fail_('not_found', 'No key with id ' + p.key_id);
  log_(actor, p._channel, 'revoke_key', 'Team', p.key_id, null, null);
  return { revoked: gone };
}

/* ---------- web entry points ---------- */

function apiMeta_(actor) {
  var tables = {};
  for (var book in SCHEMA.books) for (var t in SCHEMA.books[book]) if (canRead_(actor, t)) tables[t] = SCHEMA.books[book][t];
  return { lists: SCHEMA.lists, tables: tables, app_url: prop_('APP_URL'), anchor_monthly_inr: ANCHOR_MONTHLY_INR, grace_days: graceDays_(),
    team: readRows_('Team').filter(function (m) { return m.active === 'Yes'; }).map(function (m) { return { member_id: m.member_id, name: m.name, role: normRole_(m.role), job: m.job }; }) };
}

// Everything the app needs to open, in one call.
function apiStart_(actor) {
  return { me: actor, meta: apiMeta_(actor), clients: canRead_(actor, 'Clients') ? apiList_(actor, { table: 'Clients', limit: 2000 }).rows : [], team: apiList_(actor, { table: 'Team' }).rows };
}

var ACTIONS = {
  start: apiStart_,
  whoami: function (a) { return a; },
  meta: apiMeta_,
  list: apiList_, get: apiGet_, create: apiCreate_, update: apiUpdate_, archive: apiArchive_, delete: apiDelete_,
  dashboard: apiDashboard_, clients: apiClients_, client: apiClient_, fees: apiFees_, record_payment: apiRecordPayment_,
  tasks: apiTasks_, deliver: apiDeliver_, costs: apiCosts_, calendar: apiCalendar_, summary: apiSummary_,
  edit_period: contractAction_('edit_period'), decline_period: contractAction_('decline_period'),
  end_service: contractAction_('end_service'), restart_service: contractAction_('restart_service'),
  meetings: apiMeetings_, close_meeting: apiCloseMeeting_,
  approvals: apiApprovals_, decide: apiDecide_,
  invoice: function (a, p) { return apiInvoice_(a, p); },
  run_rules: function (a) { needAdmin_(a); return withLock_(function () { var r = runRules_(); return { created: r.created, turned_overdue: r.turned_overdue.length }; }); },
  log: function (a, p) { return apiList_(a, { table: 'Change log', limit: p.limit || 100 }); },
  create_key: apiCreateKey_, list_keys: apiListKeys_, revoke_key: apiRevokeKey_
};

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  return json_({ ok: true, service: 'Lighthouseworx Dashboard data link', version: 2, time: nowIso_(),
    how: 'POST JSON {action, params, key}. See API.md.' });
}

function doPost(e) {
  // Telegram calls this same address with ?tg=<secret>
  if (e && e.parameter && e.parameter.tg) return handleTelegramWebhook_(e);
  var body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'bad_json', message: 'Body must be JSON' }); }
  return json_(runAction_(body.key, body.action, body.params || {}, body.channel || 'API'));
}

function runAction_(key, action, params, channel) {
  try {
    var actor = actorFromKey_(key);
    var fn = ACTIONS[action];
    if (!fn) fail_('unknown_action', 'Unknown action "' + action + '". Actions: ' + Object.keys(ACTIONS).join(', '));
    if (isTele_(actor) && !TELE_ACTIONS[action]) fail_('forbidden', 'A Telecaller can only book meetings and see the meeting calendar');
    params._channel = ['App', 'API', 'Claude', 'Agent'].indexOf(channel) >= 0 ? channel : 'API';
    return { ok: true, data: fn(actor, params) };
  } catch (err) {
    return { ok: false, error: err.code || 'error', message: String(err.message || err) };
  }
}

/* ---------- Telegram ---------- */

function tgApi_(method, payload) {
  var token = prop_('TELEGRAM_TOKEN');
  if (!token) throw new Error('TELEGRAM_TOKEN is not set in Script Properties');
  var res = UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/' + method, {
    method: 'post', contentType: 'application/json', payload: JSON.stringify(payload), muteHttpExceptions: true
  });
  var out = JSON.parse(res.getContentText());
  if (!out.ok) console.warn('Telegram ' + method + ' failed: ' + res.getContentText());
  return out;
}

function tgSend_(chatId, text, buttons) {
  var msg = { chat_id: chatId, text: String(text).slice(0, 4000), disable_web_page_preview: true };
  if (buttons && buttons.length) msg.reply_markup = { inline_keyboard: buttons };
  return tgApi_('sendMessage', msg);
}

function memberByTelegram_(tgId) {
  return readRows_('Team').filter(function (m) { return String(m.telegram_id) === String(tgId) && m.active === 'Yes'; })[0];
}

// Telegram posts updates here. HtmlService answers with a plain 200, which Telegram expects.
function handleTelegramWebhook_(e) {
  if (e.parameter.tg !== props_().getProperty('TG_SECRET')) return HtmlService.createHtmlOutput('no');
  try {
    var update = JSON.parse(e.postData.contents);
    handleUpdate_(update);
  } catch (err) { console.error('telegram update failed: ' + (err.stack || err)); }
  return HtmlService.createHtmlOutput('ok');
}

function handleUpdate_(update) {
  var cache = CacheService.getScriptCache();
  var seen = 'upd_' + update.update_id;
  if (cache.get(seen)) return; // Telegram can deliver the same update twice
  cache.put(seen, '1', 21600);
  if (update.callback_query) return handleCallback_(update.callback_query);
  var msg = update.message;
  if (!msg || !msg.text) {
    if (msg && msg.chat) tgSend_(msg.chat.id, 'I can read text messages for now. Voice notes come later.');
    return;
  }
  var text = msg.text.trim(), chatId = msg.chat.id, fromId = msg.from.id;

  if (/^\/myid/.test(text)) return tgSend_(chatId, 'Your Telegram ID is ' + fromId + '. Send it to Anurag to get access.');
  if (/^\/link\s+/.test(text)) return linkOwner_(chatId, fromId, text.split(/\s+/)[1]);

  var member = memberByTelegram_(fromId);
  if (!member) return; // unknown people get no reply
  var actor = actorFromMember_(member);

  if (/^\/(start|help)/.test(text)) return tgSend_(chatId, helpText_(actor));
  if (/^\/today/.test(text)) return tgSend_(chatId, briefText_(actor));
  if (/^\/reset/.test(text)) { cache.remove('hist_' + chatId); return tgSend_(chatId, 'Conversation cleared.'); }
  runAgent_(actor, chatId, text);
}

function linkOwner_(chatId, fromId, code) {
  var want = props_().getProperty('OWNER_LINK_CODE');
  if (!want || code !== want) return tgSend_(chatId, 'That link code is not valid.');
  var owner = readRows_('Team').filter(function (m) { return normRole_(m.role) === ROLES.ADMIN && m.active === 'Yes'; })[0];
  if (!owner) return tgSend_(chatId, 'No Admin row in the Team tab yet. Run setup() first.');
  var actor = actorFromMember_(owner);
  apiUpdate_(actor, { table: 'Team', id: owner.member_id, changes: { telegram_id: String(fromId) }, _channel: 'Telegram' });
  props_().deleteProperty('OWNER_LINK_CODE');
  tgSend_(chatId, 'Linked. Hi ' + owner.name + ', this bot now answers only you (and team members you add).\n\n' + helpText_(actor));
}

function helpText_(actor) {
  if (isTele_(actor)) return 'Tell me who to book a meeting with, when, and who takes it, or ask what is on the calendar.\n\nCommands: /today, /reset, /myid.';
  return 'Tell me what happened or ask a question, in plain words. For example:\n' +
    '- Mark 3 reels delivered for Ruheen\n- What is overdue this week?\n' +
    (seesMoney_(actor) ? '- Ruheen paid 15,000 today by UPI\n- Who has not paid this month?\n- Invoice for Ruheen December\n' : '') +
    (isAdmin_(actor) ? '- Show approvals waiting\n- What is my profit this year?\n' : '') +
    (isSales_(actor) ? 'Your changes go to an Admin for approval.\n' : '') +
    '\nCommands: /today for the brief, /reset to start a fresh conversation, /myid for your Telegram ID.';
}

function handleCallback_(q) {
  var member = memberByTelegram_(q.from.id);
  tgApi_('answerCallbackQuery', { callback_query_id: q.id });
  if (!member) return;
  var actor = actorFromMember_(member);
  var chatId = q.message.chat.id, parts = String(q.data).split(':'), kind = parts[0], arg = parts[1];
  var clearButtons = function () { tgApi_('editMessageReplyMarkup', { chat_id: chatId, message_id: q.message.message_id, reply_markup: { inline_keyboard: [] } }); };
  try {
    if (kind === 'ok' || kind === 'no') {
      var cache = CacheService.getScriptCache();
      var raw = cache.get('pend_' + arg);
      clearButtons();
      if (!raw) return tgSend_(chatId, 'That request expired. Send it again.');
      cache.remove('pend_' + arg);
      if (kind === 'no') return tgSend_(chatId, 'Cancelled, nothing changed.');
      var ops = JSON.parse(raw), lines = [];
      ops.forEach(function (op) {
        try { lines.push('Done: ' + describeResult_(op.tool, runTool_(actor, op.tool, op.input, true))); }
        catch (err) { lines.push('Failed: ' + op.summary + ' (' + err.message + ')'); }
      });
      return tgSend_(chatId, lines.join('\n'));
    }
    if (kind === 'done') {
      var d = apiUpdate_(actor, { table: 'Tasks', id: arg, changes: { status: 'Done' }, _channel: 'Telegram' });
      return tgSend_(chatId, d.pending_approval ? 'Sent for approval: ' + d.summary : 'Marked done: ' + d.title + ' [' + d.task_id + ']');
    }
    if (kind === 'snz') {
      var isRem = arg.indexOf('RM-') === 0, table = isRem ? 'Reminders' : 'Tasks', col = isRem ? 'due_date' : 'end_date';
      var cur = apiGet_(actor, { table: table, id: arg });
      var changes = {}; changes[col] = addDays_(today_() > cur[col] ? today_() : cur[col], 1);
      if (isRem) changes.status = 'Snoozed';
      var res = apiUpdate_(actor, { table: table, id: arg, changes: changes, _channel: 'Telegram' });
      return tgSend_(chatId, res.pending_approval ? 'Sent for approval: ' + res.summary : 'Moved ' + arg + ' to ' + changes[col] + '.');
    }
    if (kind === 'apr' || kind === 'rej') {
      clearButtons();
      var r = apiDecide_(actor, { cr_id: arg, approve: kind === 'apr', reason: kind === 'rej' ? 'Rejected on Telegram' : '', _channel: 'Telegram' });
      return tgSend_(chatId, (kind === 'apr' ? 'Approved ' : 'Rejected ') + arg + ': ' + r.cr.summary);
    }
    if (kind === 'rdone') {
      apiUpdate_(actor, { table: 'Reminders', id: arg, changes: { status: 'Done' }, _channel: 'Telegram' });
      return tgSend_(chatId, 'Reminder ' + arg + ' closed.');
    }
  } catch (err) { tgSend_(chatId, 'Could not do that: ' + err.message); }
}

/* ---------- the agent (Claude API with tools) ---------- */

var AGENT_TOOLS = [
  { name: 'list_records', description: 'List rows of a table, optionally filtered by exact column values (a value may be a list of allowed values) or by a search word.',
    input_schema: { type: 'object', properties: { table: { type: 'string' }, filter: { type: 'object' }, search: { type: 'string' }, limit: { type: 'integer' } }, required: ['table'] } },
  { name: 'get_record', description: 'Get one row by its ID.',
    input_schema: { type: 'object', properties: { table: { type: 'string' }, id: { type: 'string' } }, required: ['table', 'id'] } },
  { name: 'create_record', description: 'Add a row. Leave the ID out: it is assigned. Use IDs for links (client_id, assigned_to). Billing periods are created automatically from Services; never create them.',
    input_schema: { type: 'object', properties: { table: { type: 'string' }, record: { type: 'object' } }, required: ['table', 'record'] } },
  { name: 'update_record', description: 'Change some columns of one row. Only send the columns that change.',
    input_schema: { type: 'object', properties: { table: { type: 'string' }, id: { type: 'string' }, changes: { type: 'object' } }, required: ['table', 'id', 'changes'] } },
  { name: 'archive_record', description: 'Archive a row (Ended, Archived or Cancelled). Admin only.',
    input_schema: { type: 'object', properties: { table: { type: 'string' }, id: { type: 'string' } }, required: ['table', 'id'] } },
  { name: 'delete_record', description: 'Delete a wrongly entered row for good. Admin only; use archive_record for finished work.',
    input_schema: { type: 'object', properties: { table: { type: 'string' }, id: { type: 'string' } }, required: ['table', 'id'] } },
  { name: 'record_payment', description: 'Record money received against a billing period (find it with client_overview or list_records Billing periods). Amount defaults to the balance; partial payments are fine.',
    input_schema: { type: 'object', properties: { billing_id: { type: 'string' }, amount_inr: { type: 'number' }, date: { type: 'string' }, method: { type: 'string', enum: ['Bank', 'UPI', 'Cash', 'Other'] }, note: { type: 'string' } }, required: ['billing_id'] } },
  { name: 'mark_delivered', description: 'Add delivered units to a task (add, default 1) or set the delivered count (delivered_qty).',
    input_schema: { type: 'object', properties: { task_id: { type: 'string' }, add: { type: 'number' }, delivered_qty: { type: 'number' } }, required: ['task_id'] } },
  { name: 'fees_month', description: 'Fees for a month (YYYY-MM): collected, pending, overdue, past overdue carried forward, with one row per billing period.',
    input_schema: { type: 'object', properties: { month: { type: 'string' } } } },
  { name: 'dashboard', description: 'Year and month collected vs previous, anchor clients, anchor/regular split, by salesperson, profit (Admin), things needing attention.',
    input_schema: { type: 'object', properties: { year: { type: 'string' } } } },
  { name: 'client_overview', description: 'One client: services, billing periods with balances, payments, tasks, reminders, pending approvals.',
    input_schema: { type: 'object', properties: { client_id: { type: 'string' } }, required: ['client_id'] } },
  { name: 'costs_month', description: 'Admin: costs, collected and profit for a month and the year so far.',
    input_schema: { type: 'object', properties: { month: { type: 'string' } } } },
  { name: 'today_summary', description: 'Overdue and upcoming tasks, reminders, renewals in 7 days, overdue fees, approvals waiting.',
    input_schema: { type: 'object', properties: {} } },
  { name: 'approvals', description: 'Change requests: Admin sees all, a salesperson their own. Filter by status Pending, Approved or Rejected.',
    input_schema: { type: 'object', properties: { status: { type: 'string' } } } },
  { name: 'decide_request', description: 'Admin: approve or reject a change request.',
    input_schema: { type: 'object', properties: { cr_id: { type: 'string' }, approve: { type: 'boolean' }, reason: { type: 'string' } }, required: ['cr_id', 'approve'] } },
  { name: 'make_invoice', description: 'Make the PDF invoice for a billing period and return its link.',
    input_schema: { type: 'object', properties: { billing_id: { type: 'string' } }, required: ['billing_id'] } }
];

var WRITE_TOOLS = { create_record: 1, update_record: 1, archive_record: 1, delete_record: 1, record_payment: 1, mark_delivered: 1, decide_request: 1, make_invoice: 1 };

function needsConfirm_(tool, input, writesSoFar) {
  if (!WRITE_TOOLS[tool] || tool === 'mark_delivered') return false;
  if (tool === 'archive_record' || tool === 'delete_record' || tool === 'record_payment' || tool === 'decide_request') return true;
  if (tool === 'make_invoice') return false;
  try { if (isFinance_(input.table)) return true; } catch (e) { return true; }
  if (input.table === 'Team' || input.table === 'Clients' && tool === 'update_record' && input.changes && (input.changes.status || input.changes.salesperson)) return true;
  return writesSoFar >= 5;
}

function runTool_(actor, tool, input, confirmed) {
  input = input || {};
  if (isTele_(actor) && ['list_records', 'get_record', 'create_record'].indexOf(tool) < 0) fail_('forbidden', 'A Telecaller can only book meetings and see the meeting calendar');
  var p = { table: input.table, id: input.id, record: input.record, changes: input.changes, filter: input.filter,
    search: input.search, limit: input.limit || 50, _channel: 'Telegram' };
  switch (tool) {
    case 'list_records': return apiList_(actor, p);
    case 'get_record': return apiGet_(actor, p);
    case 'create_record': return apiCreate_(actor, p);
    case 'update_record': return apiUpdate_(actor, p);
    case 'archive_record': return apiArchive_(actor, p);
    case 'delete_record': return apiDelete_(actor, p);
    case 'record_payment': return apiRecordPayment_(actor, { billing_id: input.billing_id, amount_inr: input.amount_inr, date: input.date, method: input.method, note: input.note, _channel: 'Telegram' });
    case 'mark_delivered': return apiDeliver_(actor, { task_id: input.task_id, add: input.add, delivered_qty: input.delivered_qty, _channel: 'Telegram' });
    case 'fees_month': return apiFees_(actor, { month: input.month });
    case 'dashboard': return apiDashboard_(actor, { year: input.year });
    case 'client_overview': return apiClient_(actor, { client_id: input.client_id });
    case 'costs_month': return apiCosts_(actor, { month: input.month });
    case 'today_summary': return apiSummary_(actor, {});
    case 'approvals': return apiApprovals_(actor, { status: input.status });
    case 'decide_request': return apiDecide_(actor, { cr_id: input.cr_id, approve: input.approve, reason: input.reason, _channel: 'Telegram' });
    case 'make_invoice': return apiInvoice_(actor, { billing_id: input.billing_id, _channel: 'Telegram' });
  }
  fail_('unknown_tool', tool);
}

function describeOp_(tool, input) {
  if (tool === 'create_record') return 'Add to ' + input.table + ': ' + JSON.stringify(input.record);
  if (tool === 'update_record') return 'Change ' + input.table + ' ' + input.id + ': ' + JSON.stringify(input.changes);
  if (tool === 'archive_record') return 'Archive ' + input.table + ' ' + input.id;
  if (tool === 'delete_record') return 'DELETE ' + input.table + ' ' + input.id + ' (permanent)';
  if (tool === 'record_payment') return 'Record payment' + (input.amount_inr ? ' of ' + inr_(input.amount_inr) : ' of the full balance') + ' for ' + input.billing_id + (input.date ? ' on ' + input.date : '');
  if (tool === 'decide_request') return (input.approve ? 'Approve ' : 'Reject ') + input.cr_id;
  return tool;
}

function describeResult_(tool, rec) {
  if (!rec || typeof rec !== 'object') return String(rec);
  if (rec.pending_approval) return 'sent for approval (' + rec.cr_id + '): ' + rec.summary;
  var keys = Object.keys(rec);
  return keys.slice(0, 5).map(function (k) { return k + '=' + (typeof rec[k] === 'object' ? JSON.stringify(rec[k]).slice(0, 80) : rec[k]); }).join(', ');
}

function agentSystem_(actor) {
  var tables = [];
  for (var book in SCHEMA.books) for (var t in SCHEMA.books[book]) {
    if (!canRead_(actor, t)) continue;
    tables.push(t + ': ' + SCHEMA.books[book][t].columns.map(function (c) { return c[0] + ':' + c[1]; }).join(', '));
  }
  var lists = Object.keys(SCHEMA.lists).map(function (k) { return k + ' = ' + SCHEMA.lists[k].join(' | '); });
  var vis = visibleClientIds_(actor);
  var clients = Object.keys(vis).filter(function (id) { return vis[id].status !== 'Ended'; })
    .map(function (id) { return id + ' ' + vis[id].name + (vis[id].approval === 'Awaiting' ? ' (awaiting approval)' : ''); });
  var team = readRows_('Team').filter(function (m) { return m.active === 'Yes'; })
    .map(function (m) { return m.member_id + ' ' + m.name + ' (' + normRole_(m.role) + (m.job ? ', ' + m.job : '') + ')'; });
  return [
    'You are the operations assistant for Lighthouseworx Digital, a marketing agency in India run by Anurag.',
    'You talk to ' + actor.name + ' (' + actor.member_id + ', role ' + actor.role + ') on Telegram. Today is ' + today_() + ' (IST).',
    'You read and change the agency\'s records only through the tools. Never invent figures, IDs or dates; look them up.',
    'How the records work: a client has one Services row per service (fee per period, paid upfront; Monthly, Quarterly, Six-monthly or Yearly).',
    'Billing periods are created automatically before each due date; money received is a Payment against a billing period (record_payment), partial payments allowed.',
    'Tasks have package_qty and delivered_qty; pending = package - delivered; use mark_delivered for "3 reels delivered".',
    isSales_(actor) ? 'This person is a Salesperson: their creates and edits become change requests for an Admin; tell them it is sent for approval.' : '',
    'Meetings are sales meetings with prospects; booking and moving them needs no approval. They are closed into clients in the app, not here.',
    isTele_(actor) ? 'This person is a Telecaller: they can only add Meetings (always say who takes it) and read the calendar.' : '',
    isService_(actor) ? 'This person is on the Service Team: they see tasks only (no money) and can mark work delivered.' : '',
    'Relative dates become YYYY-MM-DD. Amounts are whole rupees. If a name matches more than one record, or a detail is missing, ask one short question.',
    'Some changes (money, archiving, team, many at once) are held for a Yes tap; the tool result will say so. Tell the person briefly what is waiting.',
    'Reply in short plain text for a phone screen: what you changed (with IDs) or the answer. No markdown tables, no headings.',
    'Tables and columns you can use:', tables.join('\n'),
    'Allowed values:', lists.join('\n'),
    'Clients: ' + (clients.join('; ') || 'none yet'),
    'Team: ' + (team.join('; ') || 'none yet')
  ].filter(function (x) { return x; }).join('\n');
}

function claude_(system, messages) {
  var key = prop_('ANTHROPIC_API_KEY');
  if (!key) throw new Error('ANTHROPIC_API_KEY is not set in Script Properties');
  var res = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    payload: JSON.stringify({ model: prop_('CLAUDE_MODEL') || DEFAULT_MODEL, max_tokens: 1500, system: system, tools: AGENT_TOOLS, messages: messages })
  });
  var code = res.getResponseCode(), body = JSON.parse(res.getContentText());
  if (code !== 200) throw new Error('Claude API ' + code + ': ' + (body.error && body.error.message || res.getContentText()));
  return body;
}

function runAgent_(actor, chatId, text) {
  var cache = CacheService.getScriptCache();
  var hist = JSON.parse(cache.get('hist_' + chatId) || '[]');
  var messages = hist.concat([{ role: 'user', content: text }]);
  var system = agentSystem_(actor);
  var pending = [], writes = 0, finalText = '';
  tgApi_('sendChatAction', { chat_id: chatId, action: 'typing' });
  try {
    for (var turn = 0; turn < 8; turn++) {
      var resp = claude_(system, messages);
      messages.push({ role: 'assistant', content: resp.content });
      var uses = resp.content.filter(function (b) { return b.type === 'tool_use'; });
      finalText = resp.content.filter(function (b) { return b.type === 'text'; }).map(function (b) { return b.text; }).join('\n').trim();
      if (resp.stop_reason !== 'tool_use' || !uses.length) break;
      var results = uses.map(function (u) {
        var out;
        if (needsConfirm_(u.name, u.input, writes)) {
          pending.push({ tool: u.name, input: u.input, summary: describeOp_(u.name, u.input) });
          out = { held_for_confirmation: true, note: 'Not done yet. It runs only after ' + actor.name + ' taps Yes.' };
        } else {
          try { out = runTool_(actor, u.name, u.input); if (WRITE_TOOLS[u.name]) writes++; }
          catch (err) { out = { error: err.code || 'error', message: String(err.message || err) }; }
        }
        var s = JSON.stringify(out);
        if (s.length > 12000) s = s.slice(0, 12000) + '... (cut; narrow the filter)';
        return { type: 'tool_result', tool_use_id: u.id, content: s };
      });
      messages.push({ role: 'user', content: results });
    }
  } catch (err) {
    console.error(err.stack || err);
    return tgSend_(chatId, 'Sorry, something went wrong: ' + err.message);
  }
  if (finalText) tgSend_(chatId, finalText);
  if (pending.length) {
    var id = Utilities.getUuid().slice(0, 8);
    cache.put('pend_' + id, JSON.stringify(pending), 3600);
    tgSend_(chatId, 'Waiting for your OK:\n' + pending.map(function (p, i) { return (i + 1) + '. ' + p.summary; }).join('\n'),
      [[{ text: 'Yes, do it', callback_data: 'ok:' + id }, { text: 'No', callback_data: 'no:' + id }]]);
  }
  // keep a short text-only memory so "mark it done" works on the next message
  var keep = hist.concat([{ role: 'user', content: text }, { role: 'assistant', content: finalText || '(done)' }]).slice(-10);
  cache.put('hist_' + chatId, JSON.stringify(keep), 21600);
}

/* ---------- connecting Telegram ---------- */

// Run once after deploying the web app (and again after each new deployment URL).
function connectTelegram() {
  var url = props_().getProperty('WEBAPP_URL') || ScriptApp.getService().getUrl();
  if (!url || !/\/exec$/.test(url)) throw new Error('Set WEBAPP_URL in Script Properties to the web app address that ends in /exec');
  var secret = props_().getProperty('TG_SECRET');
  if (!secret) { secret = newKey_().slice(0, 32); props_().setProperty('TG_SECRET', secret); }
  var out = tgApi_('setWebhook', { url: url + '?tg=' + secret, allowed_updates: ['message', 'callback_query'], drop_pending_updates: true });
  console.log(JSON.stringify(out));
  console.log(JSON.stringify(tgApi_('getWebhookInfo', {})));
}

// Fallback if the webhook shows errors: check Telegram every minute instead.
function usePollingInstead() {
  tgApi_('deleteWebhook', { drop_pending_updates: false });
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'pollTelegram') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('pollTelegram').timeBased().everyMinutes(1).create();
  console.log('Polling every minute. Run connectTelegram() to go back to the webhook.');
}

function pollTelegram() {
  var offset = Number(props_().getProperty('TG_OFFSET') || 0);
  var out = tgApi_('getUpdates', { offset: offset, timeout: 0, allowed_updates: ['message', 'callback_query'] });
  (out.result || []).forEach(function (u) {
    props_().setProperty('TG_OFFSET', String(u.update_id + 1));
    try { handleUpdate_(u); } catch (err) { console.error(err.stack || err); }
  });
}

/* ---------- invoice PDFs ---------- */
// Business details come from Script Properties so they stay out of this public code:
//   BIZ_NAME, BIZ_ADDRESS, BIZ_PHONE, BIZ_EMAIL, BIZ_PAYMENT (bank / UPI lines), INVOICE_TERMS

function nextInvoiceNo_(date) {
  var ym = date.slice(0, 7), k = 'inv_seq_' + ym, n = Number(props_().getProperty(k) || 0) + 1;
  props_().setProperty(k, String(n));
  return 'LWX/' + ym.slice(0, 4) + '/' + ym.slice(5, 7) + '/' + ('00' + n).slice(-3);
}

function esc_(s) { return String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function longDate_(iso) {
  if (!iso) return '';
  var m = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return Number(iso.slice(8, 10)) + ' ' + m[Number(iso.slice(5, 7)) - 1] + ' ' + iso.slice(0, 4);
}

// One invoice covers every service of the client due in the same month, so it has one line per service.
// A period keeps its invoice number when the PDF is made again.
function apiInvoice_(actor, p) {
  needMoney_(actor);
  var b0 = findRow_('Billing periods', p.billing_id);
  if (!b0) fail_('not_found', 'Billing period ' + p.billing_id + ' not found');
  var c = clientById_(b0.client_id);
  if (!c || (isSales_(actor) && c.salesperson !== actor.member_id)) fail_('not_found', 'Billing period ' + p.billing_id + ' not found');
  if (closed_(b0)) fail_('bad_value', p.billing_id + ' is ' + b0.status.toLowerCase());
  var group = withLock_(function () {
    var month = b0.due_date.slice(0, 7);
    var rows = readRows_('Billing periods').filter(function (b) {
      if (b.client_id !== b0.client_id || closed_(b)) return false;
      if (b0.invoice_no) return b.invoice_no === b0.invoice_no;
      return !b.invoice_no && b.due_date.slice(0, 7) === month;
    });
    var no = b0.invoice_no || nextInvoiceNo_(today_()), date = b0.invoice_date || today_();
    rows.forEach(function (b) { if (b.invoice_no !== no) systemUpdate_('Billing periods', b.billing_id, { invoice_no: no, invoice_date: date }, p._channel); });
    log_(actor, p._channel, 'invoice', 'Billing periods', no, null, null);
    return { no: no, date: date, rows: rows.map(function (b) { var o = clean_(b); o.invoice_no = no; return o; }) };
  });
  var services = {}; readRows_('Services').forEach(function (s) { services[s.service_id] = s; });
  var html = invoiceHtml_(group.no, group.date, c, group.rows, services);
  var name = group.no.replace(/\//g, '-') + ' ' + c.name + '.pdf';
  var pdf = HtmlService.createHtmlOutput(html).getAs('application/pdf').setName(name);
  var url = '';
  try {
    var file = invoiceFolder_(group.date).createFile(pdf);
    url = file.getUrl();
  } catch (e) { console.warn('could not save invoice to Drive: ' + e); }
  return { invoice_no: group.no, invoice_date: group.date, client_name: c.name, file_name: name, file_url: url,
    total_inr: sum_(group.rows, 'amount_inr'), pdf_base64: Utilities.base64Encode(pdf.getBytes()) };
}

function invoiceFolder_(date) {
  var root = DriveApp.getFolderById(prop_('BACKUP_FOLDER_ID')).getParents().next();
  var child = function (parent, nm) { var it = parent.getFoldersByName(nm); return it.hasNext() ? it.next() : parent.createFolder(nm); };
  return child(child(root, 'Invoices'), date.slice(0, 7));
}

function invoiceHtml_(no, date, c, rows, services) {
  var biz = { name: prop_('BIZ_NAME') || 'Lighthouseworx Digital', address: prop_('BIZ_ADDRESS'), phone: prop_('BIZ_PHONE'), email: prop_('BIZ_EMAIL'),
    payment: prop_('BIZ_PAYMENT'), terms: prop_('INVOICE_TERMS') || 'Fees are payable in advance at the start of each period.' };
  var total = sum_(rows, 'amount_inr'), got = sum_(rows, 'received_inr'), due = Math.max(total - got, 0);
  var lines = rows.map(function (b) {
    var s = services[b.service_id] || {};
    return '<tr><td><b>' + esc_(s.service || 'Service') + '</b>' + (s.campaign ? '<br><span class="m">' + esc_(s.campaign) + '</span>' : '') + '</td>' +
      '<td>' + esc_(longDate_(b.period_start)) + ' to ' + esc_(longDate_(b.period_end)) + '<br><span class="m">' + esc_(s.contract_type || '') + ', paid in advance</span></td>' +
      '<td class="r">' + esc_(inr_(b.amount_inr)) + '</td></tr>';
  }).join('');
  var nl = function (s) { return esc_(s).replace(/\n/g, '<br>'); };
  return '<html><head><meta charset="utf-8"><style>' +
    '@page{size:A4;margin:0}body{margin:0;font-family:Helvetica,Arial,sans-serif;color:#0F0F0F;font-size:12px}' +
    '.top{height:8px;background:#F2B705}.wrap{padding:36px 44px}' +
    '.head{width:100%;border-collapse:collapse}.head td{vertical-align:top}.r{text-align:right}' +
    'h1{font-size:28px;letter-spacing:2px;margin:0 0 6px;color:#0F0F0F}.m{color:#3A3A3A;font-size:11px}' +
    '.box{margin-top:26px;width:100%;border-collapse:collapse}.box td{vertical-align:top;width:50%}' +
    '.lbl{font-size:10px;letter-spacing:1px;text-transform:uppercase;color:#3A3A3A;margin-bottom:4px}' +
    '.items{width:100%;border-collapse:collapse;margin-top:26px}.items th{background:#0F0F0F;color:#fff;text-align:left;font-size:10px;letter-spacing:1px;text-transform:uppercase;padding:9px 10px}' +
    '.items td{padding:10px;border-bottom:1px solid #e4e4e0;vertical-align:top}.items th.r,.items td.r{text-align:right}' +
    '.tot{width:46%;margin-left:54%;border-collapse:collapse;margin-top:14px}.tot td{padding:6px 10px}.tot .due td{background:#F7F7F5;border-top:2px solid #F2B705;font-size:15px;font-weight:bold}' +
    '.pay{margin-top:30px;padding:14px 16px;background:#F7F7F5;border-left:4px solid #F2B705}.foot{margin-top:34px;border-top:1px solid #3A3A3A;padding-top:12px;color:#3A3A3A;font-size:11px}' +
    '</style></head><body><div class="top"></div><div class="wrap">' +
    '<table class="head"><tr><td><img src="data:image/png;base64,' + LOGO_PNG_B64 + '" style="width:230px"><div class="m" style="margin-top:10px">' +
    '<b style="color:#0F0F0F">' + esc_(biz.name) + '</b>' + (biz.address ? '<br>' + nl(biz.address) : '') + (biz.phone ? '<br>' + esc_(biz.phone) : '') + (biz.email ? '<br>' + esc_(biz.email) : '') + '</div></td>' +
    '<td class="r"><h1>INVOICE</h1><div><b>' + esc_(no) + '</b></div><div class="m">Date: ' + esc_(longDate_(date)) + '</div></td></tr></table>' +
    '<table class="box"><tr><td><div class="lbl">Bill to</div><b>' + esc_(c.name) + '</b>' + (c.contact_name ? '<br>' + esc_(c.contact_name) : '') +
    (c.phone ? '<br>' + esc_(c.phone) : '') + (c.city ? '<br>' + esc_(c.city) : '') + '</td>' +
    '<td class="r"><div class="lbl">Amount due</div><div style="font-size:22px;font-weight:bold">' + esc_(inr_(due)) + '</div><div class="m">Due ' + esc_(longDate_(rows.map(function (b) { return b.due_date; }).sort()[0])) + '</div></td></tr></table>' +
    '<table class="items"><tr><th>Service</th><th>Period</th><th class="r">Amount</th></tr>' + lines + '</table>' +
    '<table class="tot"><tr><td>Total</td><td class="r">' + esc_(inr_(total)) + '</td></tr>' +
    (got ? '<tr><td>Received</td><td class="r">' + esc_(inr_(got)) + '</td></tr>' : '') +
    '<tr class="due"><td>Balance due</td><td class="r">' + esc_(inr_(due)) + '</td></tr></table>' +
    (biz.payment ? '<div class="pay"><div class="lbl">Payment details</div>' + nl(biz.payment) + '</div>' : '') +
    '<div class="foot">' + esc_(biz.terms) + '<br>Thank you for working with ' + esc_(biz.name) + '.</div>' +
    '</div></body></html>';
}

/* ---------- briefs and alerts ---------- */

function briefText_(actor) {
  var s = apiSummary_(actor, {}), L = [];
  var tk = function (d) { return '- ' + d.title + (d.client_name ? ' (' + d.client_name + ')' : '') + ': ' + d.pending_qty + ' of ' + d.package_qty + ' pending' + (d.end_date ? ', by ' + d.end_date : '') + ' [' + d.task_id + ']'; };
  var fee = function (b) { return '- ' + b.client_name + ', ' + b.service + (b.campaign ? ' (' + b.campaign + ')' : '') + ': ' + inr_(b.balance_inr) + ' due ' + b.due_date + ' [' + b.billing_id + ']'; };
  L.push('Brief for ' + s.today + (s.active_clients !== undefined ? ', ' + s.active_clients + ' active clients' : ''));
  if (s.overdue_fees) {
    L.push(''); L.push(s.overdue_fees.length ? 'Fees overdue (' + inr_(sum_(s.overdue_fees, 'balance_inr')) + '):' : 'No overdue fees.');
    s.overdue_fees.slice(0, 10).forEach(function (b) { L.push(fee(b)); });
    if (s.renewals.length) { L.push(''); L.push('Due in the next 7 days:'); s.renewals.slice(0, 10).forEach(function (b) { L.push(fee(b)); }); }
    if (s.approvals_pending) { L.push(''); L.push(s.approvals_pending + ' change request' + (s.approvals_pending === 1 ? '' : 's') + (isAdmin_(actor) ? ' waiting for your approval.' : ' waiting for an Admin.')); }
  }
  if (s.meetings_today && (s.meetings_today.length || isTele_(actor))) {
    L.push(''); L.push(s.meetings_today.length ? 'Meetings today:' : 'No meetings today.');
    s.meetings_today.forEach(function (r) { L.push('- ' + r.time + ' ' + r.name + (r.place ? ', ' + r.place : '') + ' [' + r.meeting_id + ']'); });
  }
  if (!isTele_(actor)) { L.push(''); L.push(s.overdue_tasks.length ? 'Delivery overdue (' + s.overdue_tasks.length + '):' : 'No delivery overdue.'); }
  s.overdue_tasks.slice(0, 10).forEach(function (d) { L.push(tk(d)); });
  if (s.tasks_due_this_week.length) { L.push(''); L.push('Due this week:'); s.tasks_due_this_week.slice(0, 10).forEach(function (d) { L.push(tk(d)); }); }
  if (s.reminders.length) { L.push(''); L.push('Reminders:'); s.reminders.forEach(function (r) { L.push('- ' + r.text + ', ' + r.due_date + ' [' + r.reminder_id + ']'); }); }
  var app = prop_('APP_URL'); if (app) { L.push(''); L.push(app); }
  return L.join('\n');
}

function briefButtons_(actor) {
  var s = apiSummary_(actor, {}), rows = [];
  s.reminders.filter(function (r) { return r.due_date <= s.today; }).slice(0, 3).forEach(function (r) {
    rows.push([{ text: 'Close ' + r.reminder_id, callback_data: 'rdone:' + r.reminder_id }, { text: 'Snooze ' + r.reminder_id, callback_data: 'snz:' + r.reminder_id }]);
  });
  s.overdue_tasks.slice(0, 3).forEach(function (d) {
    rows.push([{ text: 'Done ' + d.task_id, callback_data: 'done:' + d.task_id }, { text: 'Snooze ' + d.task_id, callback_data: 'snz:' + d.task_id }]);
  });
  return rows;
}

// Runs every morning at 9:00 IST: renewals and statuses first, then one brief per person.
function dailyJob() {
  var t = today_(), rules;
  try { rules = withLock_(function () { return runRules_(t); }); } catch (err) { console.error('rules: ' + (err.stack || err)); rules = { turned_overdue: [] }; }
  rules.turned_overdue.forEach(function (b) {
    var c = clientById_(b.client_id);
    notifyMoneyPeople_(c, 'Fee overdue: ' + (c ? c.name : b.client_id) + ', ' + inr_(balance_(b)) + ' due since ' + b.due_date + ' [' + b.billing_id + ']');
  });
  deliveryOverdueAlerts_(t);
  var monday = Utilities.formatDate(new Date(), TZ, 'u') === '1';
  readRows_('Team').filter(function (m) { return m.active === 'Yes' && m.telegram_id && m.kind !== 'Agent'; }).forEach(function (m) {
    try {
      var actor = actorFromMember_(m), s = apiSummary_(actor, {});
      var quiet = !s.overdue_tasks.length && !s.tasks_due_this_week.length && !s.reminders.length && !(s.renewals || []).length && !(s.overdue_fees || []).length && !s.approvals_pending && !(s.meetings_today || []).length;
      if (quiet && !isAdmin_(actor)) return;
      tgSend_(m.telegram_id, briefText_(actor), briefButtons_(actor));
      if (isAdmin_(actor) && monday) weeklySummary_(m.telegram_id, actor, t);
    } catch (err) { console.error('daily job for ' + m.member_id + ': ' + (err.stack || err)); }
  });
}

// The day after a task's end date with units still pending: tell its assignee, the Admins and the salesperson.
function deliveryOverdueAlerts_(t) {
  var y = addDays_(t, -1);
  readRows_('Tasks').forEach(function (x) {
    if (x.status !== 'Open' || x.end_date !== y || (Number(x.delivered_qty) || 0) >= (Number(x.package_qty) || 0)) return;
    var c = clientById_(x.client_id);
    if (c && !clientIsLive_(c)) return;
    var text = 'Delivery overdue: ' + x.title + (c ? ' (' + c.name + ')' : '') + ', ' + ((Number(x.package_qty) || 0) - (Number(x.delivered_qty) || 0)) + ' of ' + x.package_qty + ' pending, was due ' + x.end_date + ' [' + x.task_id + ']';
    var sentTo = {};
    readRows_('Team').forEach(function (m) {
      if (m.active !== 'Yes' || !m.telegram_id || sentTo[m.telegram_id]) return;
      if (normRole_(m.role) === ROLES.ADMIN || m.member_id === x.assigned_to || (c && c.salesperson === m.member_id)) { sentTo[m.telegram_id] = 1; tgSend_(m.telegram_id, text); }
    });
  });
}

function weeklySummary_(chatId, actor, t) {
  var lastWeek = addDays_(t, -7);
  var pays = readRows_('Payments').filter(function (p) { return p.date >= lastWeek && p.date < t; });
  var c = apiCosts_(actor, { month: t.slice(0, 7) });
  var L = ['Weekly summary', '', 'Collected last week: ' + inr_(sum_(pays, 'amount_inr')) + ' from ' + pays.length + ' payment' + (pays.length === 1 ? '' : 's'),
    'This month so far: collected ' + inr_(c.totals.month_collected) + ', costs ' + inr_(c.totals.month_costs) + ', profit ' + inr_(c.totals.month_profit),
    'Year so far: collected ' + inr_(c.totals.year_collected) + ', costs ' + inr_(c.totals.year_costs) + ', profit ' + inr_(c.totals.year_profit)];
  tgSend_(chatId, L.join('\n'));
}

/* ---------- backups ---------- */

// Runs every night: dated copies of both sheets in the Backups folder, kept 30 days.
function nightlyBackup() {
  var folder = DriveApp.getFolderById(prop_('BACKUP_FOLDER_ID'));
  var stamp = today_();
  [['OPS_ID', 'Operations'], ['FIN_ID', 'Finance']].forEach(function (x) {
    DriveApp.getFileById(prop_(x[0])).makeCopy('Backup ' + x[1] + ' ' + stamp, folder);
  });
  var cutoff = new Date(Date.now() - 30 * 864e5), files = folder.getFiles();
  while (files.hasNext()) { var f = files.next(); if (f.getDateCreated() < cutoff && /^Backup /.test(f.getName())) f.setTrashed(true); }
}

/* ---------- one-time setup ---------- */

// Run once from the editor: Run > setup. Read the Execution log afterwards.
function setup_() {
  var p = props_();
  ['OPS_ID', 'FIN_ID', 'BACKUP_FOLDER_ID'].forEach(function (k) { if (!p.getProperty(k)) p.setProperty(k, DEFAULT_IDS[k]); });

  // make any missing tab, and put the header row in place
  ensureTabs_();
  // text format on every non-number column so IDs, dates and phones stay as typed
  for (var book in SCHEMA.books) for (var table in SCHEMA.books[book]) {
    var sh = sheet_(table), cols = SCHEMA.books[book][table].columns;
    cols.forEach(function (c, i) { sh.getRange(2, i + 1, sh.getMaxRows() - 1, 1).setNumberFormat(c[1] === 'number' ? '0' : '@'); });
  }

  var team = readRows_('Team');
  var owner = team.filter(function (m) { return normRole_(m.role) === ROLES.ADMIN; })[0];
  if (!owner) {
    owner = { member_id: 'TM-001', name: 'Anurag', role: ROLES.ADMIN, job: 'Founder', kind: 'Person', telegram_id: '', email: Session.getEffectiveUser().getEmail(), active: 'Yes' };
    writeRow_('Team', team.length ? team[team.length - 1]._row + 1 : 2, owner);
  } else if (owner.role === 'Owner') {
    owner.role = ROLES.ADMIN; writeRow_('Team', owner._row, clean_(owner));
  }

  var hasOwnerKey = Object.keys(p.getProperties()).some(function (k) {
    return k.indexOf('key_') === 0 && JSON.parse(p.getProperty(k)).member_id === owner.member_id;
  });
  var key = '';
  if (!hasOwnerKey) {
    key = newKey_();
    p.setProperty('key_' + sha256_(key), JSON.stringify({ member_id: owner.member_id, label: 'Admin (setup)', created: nowIso_(), tail: key.slice(-6) }));
  }
  var code = String(Math.floor(100000 + Math.random() * 900000));
  p.setProperty('OWNER_LINK_CODE', code);

  installTriggers();

  console.log('Setup done.');
  if (key) console.log('YOUR OWNER ACCESS KEY (copy it now, it is shown only once): ' + key);
  else console.log('An Admin key already exists. To make a new one, run makeOwnerKey().');
  console.log('To link Telegram later, send this to your bot: /link ' + code);
}

// Tabs the schema needs that the sheets do not have yet (v1 to v2), with their header row.
// Old column names that v2 renamed; their data moves to the new name.
var RENAMED_COLUMNS = { contact_phone: 'phone', service_type: 'service' };

function ensureTabs_() {
  for (var book in SCHEMA.books) {
    var ss = SpreadsheetApp.openById(prop_(book === 'Finance' ? 'FIN_ID' : 'OPS_ID'));
    for (var table in SCHEMA.books[book]) {
      var cols = SCHEMA.books[book][table].columns.map(function (c) { return c[0]; });
      var sh = ss.getSheetByName(table);
      if (!sh) { sh = ss.insertSheet(table); console.log('Added tab ' + table + ' to ' + book); }
      var width = Math.max(sh.getLastColumn(), cols.length, 1);
      // Old dropdown rules from v1 reject v2 values (a phone where status was); the data link checks values.
      if (sh.getMaxRows() > 1) sh.getRange(2, 1, sh.getMaxRows() - 1, width).clearDataValidations();
      var head = sh.getRange(1, 1, 1, width).getDisplayValues()[0];
      while (head.length && !head[head.length - 1]) head.pop();
      if (head.join('|') === cols.join('|')) continue;
      var last = sh.getLastRow();
      if (last > 1 && head.length) {
        if (head[0] !== cols[0]) throw new Error('Tab ' + table + ' has data under different columns; fix it by hand first');
        // Move each value to its column by name, so existing rows keep their meaning.
        var data = sh.getRange(2, 1, last - 1, head.length).getValues();
        var out = data.map(function (row) {
          var o = {}; head.forEach(function (h, i) { o[RENAMED_COLUMNS[h] && cols.indexOf(h) < 0 ? RENAMED_COLUMNS[h] : h] = row[i]; });
          return cols.map(function (c) { return o[c] === undefined ? '' : o[c]; });
        });
        sh.getRange(2, 1, last - 1, width).clearContent();
        sh.getRange(2, 1, out.length, cols.length).setValues(out);
        console.log('Moved ' + out.length + ' row(s) of ' + table + ' to the v2 columns');
      }
      sh.getRange(1, 1, 1, width).clearContent();
      sh.getRange(1, 1, 1, cols.length).setValues([cols]);
      if (sh.setFrozenRows) sh.setFrozenRows(1);
    }
  }
}

// One-off fresh start: clears every record (clients, services, billing, payments, tasks, reminders,
// costs, cost rates, change requests and the unused v1 tabs) and restarts all IDs at 001.
// Keeps Team (so access keys still work) and the Change log (the history of edits).
// Run from the Apps Script editor. It cannot be undone, apart from the nightly backup.
// Refuses while there are clients, unless the Script Property ALLOW_FRESH_START is set to yes (used once).
var KEEP_ON_FRESH_START = { 'Team': 1, 'Change log': 1 };
function freshStart() {
  var n = readRows_('Clients').length;
  if (n && props_().getProperty('ALLOW_FRESH_START') !== 'yes') {
    throw new Error('Stopped: ' + n + ' client(s) would be erased. If you really want that, add the Script Property ALLOW_FRESH_START = yes and run it again.');
  }
  props_().deleteProperty('ALLOW_FRESH_START');
  withLock_(function () {
    var books = { Operations: SpreadsheetApp.openById(prop_('OPS_ID')), Finance: SpreadsheetApp.openById(prop_('FIN_ID')) };
    var clear = function (ss, name) {
      var sh = ss.getSheetByName(name);
      if (sh && sh.getLastRow() > 1) { sh.getRange(2, 1, sh.getLastRow() - 1, Math.max(sh.getLastColumn(), 1)).clearContent(); console.log('Cleared ' + name); }
    };
    for (var book in SCHEMA.books) for (var table in SCHEMA.books[book]) {
      if (KEEP_ON_FRESH_START[table]) continue;
      clear(books[book], table);
      props_().deleteProperty('seq_' + table);
      delete ROW_CACHE_[table];
    }
    ['Projects', 'Deliverables'].forEach(function (t) { clear(books.Operations, t); });
    ['Contracts', 'Invoices', 'Expenses'].forEach(function (t) { clear(books.Finance, t); });
    var all = props_().getProperties();
    Object.keys(all).forEach(function (k) { if (/^opening_|^inv_seq_|^endclient_/.test(k)) props_().deleteProperty(k); });
  });
  console.log('Done. Everything is cleared; the next client you add will be CL-001.');
}

function makeOwnerKey() {
  var owner = readRows_('Team').filter(function (m) { return normRole_(m.role) === ROLES.ADMIN && m.active === 'Yes'; })[0];
  var key = newKey_();
  props_().setProperty('key_' + sha256_(key), JSON.stringify({ member_id: owner.member_id, label: 'Admin (manual)', created: nowIso_(), tail: key.slice(-6) }));
  console.log('NEW OWNER ACCESS KEY: ' + key);
}

function newTelegramLinkCode() {
  var code = String(Math.floor(100000 + Math.random() * 900000));
  props_().setProperty('OWNER_LINK_CODE', code);
  console.log('Send this to your bot: /link ' + code);
}

function installTriggers() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (['dailyJob', 'nightlyBackup'].indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('dailyJob').timeBased().everyDays(1).atHour(9).inTimezone(TZ).create();
  ScriptApp.newTrigger('nightlyBackup').timeBased().everyDays(1).atHour(2).inTimezone(TZ).create();
}

// Quick self-test you can run from the editor after setup.
function selfTest() {
  var owner = readRows_('Team').filter(function (m) { return normRole_(m.role) === ROLES.ADMIN; })[0];
  var a = actorFromMember_(owner);
  console.log('Tables readable: ' + allTables_().filter(function (t) { return canRead_(a, t); }).join(', '));
  console.log('Summary: ' + JSON.stringify(apiSummary_(a, {})).slice(0, 500));
  console.log('Dashboard: ' + JSON.stringify(apiDashboard_(a, {}).year_tracker).slice(0, 300));
}
