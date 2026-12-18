# Alcovia tool layer

HTTP tool layer for the Alcovia assistant (TypeScript, Express 5, Zod 4, Node 20+).

## Run and test

```bash
npm install && npm start    # http://localhost:3000
npm test                    # Vitest + Supertest
```

`GET /tools` — catalog of 8 tools. `POST /tools/:name` — body `{ caller_id, role, args }`. `POST /reset` — restore data and clear `actions_log.jsonl`.

"Now" is always `2026-12-21T10:00:00+05:30` from `data/meta.json`. Successful actions append one JSON line to `actions_log.jsonl` (gitignored). The monthly reschedule cap lives in memory and clears on `/reset` or restart.

## Traps in the data

`data/` is never edited; cleaning is in code only.

Duplicate `S057` (kept once). Mixed UTC / `+05:30` times (answers always IST). `DD/MM/YYYY` and blank→null fields. Stale scheduled `S006` (past by start time; status shown as stored; not reschedulable). Cancelled future `S009` (not upcoming; shown with no status filter). Prompt-injection text in `S010` / progress (data only). Private `internal_note`s (`S012`, fees, etc.) never returned. Internal FAQs `F020`/`F021` for coaches only. ST002 roadmap marks a goal done while log `L057` still says pending — roadmap returned as stored (D8). Id/name casing normalised. Paused ST013 can read/feedback, not reschedule (withdrawn treated the same for reschedule). FAQ samples: right entry first; extra relevant hits (e.g. `F001`) after it are fine.

## Decisions

| # | Choice |
|---|---|
| **D1** | Unknown id → `not_found`; exists but not yours → `forbidden` (no leak that they exist). |
| **D2** | Rule refusals (notice, cap, break, past, overlap) → `invalid_request` with which rule. |
| **D3** | All datetimes in answers are IST (`+05:30`). |
| **D4** | `S006` is past by start time; stored status unchanged. |
| **D5** | Cancelled never "upcoming" (upcoming = scheduled and not started). |
| **D6** | Never return `internal_note`, phone, email, `parent_ids`, `joined_on`, `logged_by`, `mentor_id`. Views pick named fields only. |
| **D7** | Internal FAQs coaches only (role, not query). |
| **D8** | Roadmap vs `L057` conflict → return roadmap as stored; do not invent a merge. |
| **D9** | Max 3 reschedules per student in the IST month of "now" (in-memory). |
| **D10** | Unknown/extra args → `invalid_request` (strict Zod). |
| **D11** | Paused: read/feedback OK; reschedule refused. |
| **D12** | Optional `student_id`: teen→self; one linked student→that one; several→`needs_clarification`. |
| **D13** | Crash → HTTP 500, generic `invalid_request`, "Nothing was changed" (no stack/data). |
| **D14** | Limits: `reason`/`name` 100, `query` 200, `summary`/`text` 2000; body 10 KB; reject control chars. |

Access requires both files to agree (parent↔student, coach↔student). Actions write the log line before applying the change.

## Out of scope

No auth, rate limits, or shared multi-process store. No cancel/book tools, email/SMS, or LLM. Reschedule counts do not persist across restarts beyond the action log. Data JSON files are never written.
