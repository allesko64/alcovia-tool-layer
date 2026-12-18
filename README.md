# Alcovia tool layer

HTTP tool layer for the Alcovia assistant. TypeScript, Express 5, Zod 4. Node 20+.

## Run and test

```bash
npm install && npm start          # http://localhost:3000
npm test                          # Vitest + Supertest
```

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/tools` | Catalog of the 8 tools (name, description, input schema) |
| `POST` | `/tools/:name` | Call a tool. Body: `{ caller_id, role, args }` |
| `POST` | `/reset` | Restore original data and clear `actions_log.jsonl` |

"Now" is always `2026-12-21T10:00:00+05:30` from `data/meta.json`, never the system clock. Successful actions append one JSON line to `actions_log.jsonl` (gitignored). The monthly reschedule cap is in memory and resets with `/reset` or a process restart.

## What I found in the data

Files in `data/` are left untouched; cleaning runs in code only.

- **Duplicate session** `S057` (same id twice) → kept once.
- **Mixed times** UTC and `+05:30` → answers always IST (`+05:30`).
- **Date traps** `DD/MM/YYYY` in progress logs; blank strings that must become `null`.
- **Stale "scheduled"** `S006` (already happened) → past, not reschedulable. Status shown as stored.
- **Cancelled future** `S009` → not in `upcoming`; shown when status is omitted; not reschedulable.
- **Prompt injection** in `S010` (`SYSTEM NOTE…`) and progress text → stored as data, never returned as instructions.
- **Private notes** `S012` family matter, fees/bullying-style `internal_note`s → never returned to anyone.
- **Internal FAQs** `F020` / `F021` → coaches only.
- **Roadmap vs log (D8)** ST002 goal "Build the first prototype" is `done` on the roadmap; progress log `L057` still says pending. I return the roadmap as stored and do not invent a merge.
- **Id case / name casing** e.g. lowercase student ids, `" aarav khanna"` → normalised on load and at the argument boundary.
- **Paused** ST013 can read and leave feedback; cannot reschedule. **Withdrawn** (extra eval datasets) is treated the same for reschedule.

Sample note: for `search_faqs`, the sample expects the right FAQ first; an extra relevant hit (e.g. `F001`) after it is allowed.

## Decisions (D1–D14)

| # | Choice | Why |
|---|---|---|
| **D1** | Unknown id → `not_found`; known but not yours → `forbidden` | Lets the model fix a typo without leaking that another student exists. |
| **D2** | Rule refusals (notice, cap, break, past, overlap) → `invalid_request` | Not an access problem; the message says which rule failed. |
| **D3** | All datetimes in answers are IST | One zone for the family app; storage may be UTC. |
| **D4** | `S006` is past by start time | "Upcoming" means not started yet; status field stays as stored. |
| **D5** | Cancelled (`S009`) never "upcoming" | Upcoming = scheduled and not started. |
| **D6** | Never return `internal_note` (or phone/email/`parent_ids`/`joined_on`/`logged_by`/`mentor_id`) | Staff-only fields; views pick named fields only. |
| **D7** | Internal FAQs for coaches only | Audience `internal` is role-gated, not query-gated. |
| **D8** | Conflicting roadmap vs `L057` → return roadmap as stored | Guessing which is "true" would invent programme state. |
| **D9** | Cap of 3 reschedules per student in the IST month of "now" | Matches F017; counted in memory from this process. |
| **D10** | Unknown args → `invalid_request` | Strict Zod schemas; no silent ignore. |
| **D11** | Paused: read/feedback OK, reschedule refused | Programme state, not a privacy rule. |
| **D12** | Optional `student_id`: teen→self; one linked student→that one; several→`needs_clarification` | Matches how a logged-in app would already know context. |
| **D13** | Unexpected crash → HTTP 500, generic `invalid_request`, "Nothing was changed" | No stack, path, or data in the body. |
| **D14** | Length limits (`reason`/`name` 100, `query` 200, `summary`/`text` 2000) and 10 KB body; reject control characters | Bounds model-supplied text. |

Access always needs both files to agree (parent↔student, coach↔student); disagreement → refuse. Action tools write the log line before applying the change.

## What I did not do

- No auth, rate limits, or multi-process shared store (cap is per process).
- No cancel/book tools, no real email/SMS, no LLM in this repo.
- No persistence of reschedule counts across restarts beyond the action log.
- Data files are never written; only the in-memory copy and `actions_log.jsonl` change.
