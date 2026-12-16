# Conventions

## Server

- The rules live in `src/server/expenses.ts`. Handlers only parse the request, call a rule
  and shape the response.
- Every permission is checked on the server. The page hides what a user can't do, but that's
  only for them: the API is called by other tools too (the mobile app, finance's scripts).
- Expected failures throw an `HttpError` with its status and a message for people.
- An expense's status only moves as `TRANSITIONS` allows, through `moveTo()`.

## Money

- Amounts are integer cents (`amountCents`) with their `currency`. Only the page turns them
  into text, with `formatMoney`.

## Page

- Data comes from `src/web/api.ts`; components don't call `fetch` themselves.
- After a change, the page shows what the API answered, not what it expected.
- Tests render the page against the real handlers through `src/test-server.ts`.
