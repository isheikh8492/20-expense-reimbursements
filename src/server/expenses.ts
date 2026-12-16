import type { Currency, CurrencyTotal, Expense, ExpenseStatus, Page, User } from '../shared/types'
import { HttpError } from './errors'
import type { StoredExpense, Store } from './store'
import { recordPayout } from './payouts'

export const PAGE_SIZE = 25

// How an expense's status may move. Anything else is refused.
export const TRANSITIONS: Record<ExpenseStatus, ExpenseStatus[]> = {
  submitted: ['approved', 'rejected'],
  approved: ['reimbursed'],
  rejected: [],
  reimbursed: []
}

export function moveTo(expense: StoredExpense, status: ExpenseStatus) {
  if (!TRANSITIONS[expense.status].includes(status)) {
    throw new HttpError(409, `An expense that is ${expense.status} can't become ${status}`)
  }
  expense.status = status
}

export function requireUser(store: Store, userId: string | undefined): User {
  const user = userId ? store.users.get(userId) : undefined
  if (!user) throw new HttpError(403, 'Sign in first')
  return user
}

// Employees see their own expenses; managers and finance see everyone's
export function canSee(user: User, expense: StoredExpense) {
  return user.role !== 'employee' || expense.ownerId === user.id
}

function find(store: Store, user: User, id: string) {
  const expense = store.expenses.get(id)
  if (!expense || !canSee(user, expense)) throw new HttpError(404, 'No such expense')
  return expense
}

// The expenses the user can see, newest first, a page at a time. The cursor is the id of
// the last expense of the previous page.
export function listExpenses(store: Store, user: User, cursor: string | null): Page<Expense> {
  const visible = [...store.expenses.values()]
    .filter((expense) => canSee(user, expense))
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt) || b.id.localeCompare(a.id))
  const at = cursor ? visible.findIndex((expense) => expense.id === cursor) : -1
  if (cursor && at < 0) throw new HttpError(400, 'That page is no longer there. Reload the list.')
  const start = at + 1
  const items = visible.slice(start, start + PAGE_SIZE)
  const last = items.at(-1)
  const more = start + PAGE_SIZE < visible.length
  return {
    items: items.map((expense) => toApi(store, expense)),
    nextCursor: more && last ? last.id : null
  }
}

export function getAmountOwed(store: Store, user: User): CurrencyTotal[] {
  if (user.role !== 'finance') throw new HttpError(403, 'Only finance can view the amount owed')
  const totals = new Map<Currency, number>()
  for (const expense of store.expenses.values()) {
    if (expense.status === 'approved') {
      totals.set(expense.currency, (totals.get(expense.currency) ?? 0) + expense.amountCents)
    }
  }
  return Array.from(totals, ([currency, amountCents]) => ({ currency, amountCents }))
}

// Nobody signs off their own expense: the person who spent the money can't be the one who
// says the company owes it.
function decide(store: Store, user: User, id: string, status: 'approved' | 'rejected') {
  if (user.role === 'employee') throw new HttpError(403, 'Only managers and finance decide on expenses')
  const expense = find(store, user, id)
  if (expense.ownerId === user.id) throw new HttpError(403, "You can't decide on your own expense")
  moveTo(expense, status)
  expense.decidedBy = user.id
  return toApi(store, expense)
}

export const approveExpense = (store: Store, user: User, id: string) =>
  decide(store, user, id, 'approved')

export const rejectExpense = (store: Store, user: User, id: string) =>
  decide(store, user, id, 'rejected')

export function reimburseExpense(store: Store, user: User, id: string, paidAt: string) {
  if (user.role !== 'finance') throw new HttpError(403, 'Only finance reimburses expenses')
  const expense = find(store, user, id)
  moveTo(expense, 'reimbursed')
  recordPayout(store, expense, user.id, paidAt)
  return toApi(store, expense)
}

export function toApi(store: Store, expense: StoredExpense): Expense {
  return {
    ...expense,
    ownerName: store.users.get(expense.ownerId)?.name ?? expense.ownerId
  }
}
