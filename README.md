# Expenses

A small expenses app: people submit what they spent for work, a manager or someone in
finance approves or rejects it, and finance pays approved expenses back. A Node API
(`src/server/`) and the React page that uses it (`src/web/`), sharing their types
(`src/shared/`). Everything is in memory; the HTTP server, the database and the bank
export aren't part of this repository.

Read `CONVENTIONS.md` before changing anything.

How to run (Node 22.22.2+, or 24.15+): `npm install`, then `npm test` and `npm run typecheck`

## Files

| File | What it holds |
| --- | --- |
| `src/shared/types.ts` | Users, roles, expenses and pages of results, as the API sends them |
| `src/server/store.ts` | The in-memory data, and a seed for local use |
| `src/server/expenses.ts` | The rules: who sees and changes which expense, and how its status moves |
| `src/server/payouts.ts` | The payout ledger the bank export reads |
| `src/server/handlers.ts` | The API routes: parse the request, call the rules, shape the response |
| `src/web/api.ts` | The page's client for the API |
| `src/web/ExpensesPage.tsx` | The expenses page |
| `src/web/format.ts` | Money and dates as the page shows them |
| `src/test-server.ts` | Routes the page's `fetch` calls to the handlers, for tests |

## The API

| Route | What it does |
| --- | --- |
| `GET /api/me` | The signed-in user |
| `GET /api/expenses?cursor=` | Expenses the user can see, newest first, 25 per page; `nextCursor` is null on the last page |
| `POST /api/expenses/:id/approve` | Approves a submitted expense |
| `POST /api/expenses/:id/reject` | Rejects a submitted expense |
