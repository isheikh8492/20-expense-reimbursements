import type { Currency, ExpenseStatus, User } from '../shared/types'

export type StoredExpense = {
  id: string
  ownerId: string
  description: string
  amountCents: number
  currency: Currency
  status: ExpenseStatus
  submittedAt: string
  decidedBy: string | null
}

// What finance's bank export pays: one row per expense paid back
export type Payout = {
  expenseId: string
  payeeId: string
  amountCents: number
  currency: Currency
  paidBy: string
  paidAt: string
}

export class Store {
  readonly users = new Map<string, User>()
  readonly expenses = new Map<string, StoredExpense>()
  readonly payouts: Payout[] = []
  private nextId = 1

  addUser(user: User) {
    this.users.set(user.id, user)
    return user
  }

  addExpense(expense: Omit<StoredExpense, 'id'>) {
    const stored = { ...expense, id: `exp_${this.nextId++}` }
    this.expenses.set(stored.id, stored)
    return stored
  }
}

// A store with a few people and expenses, for running the page locally
export function seededStore() {
  const store = new Store()
  store.addUser({ id: 'ada', name: 'Ada Lovelace', role: 'employee' })
  store.addUser({ id: 'max', name: 'Max Planck', role: 'manager' })
  store.addUser({ id: 'fiona', name: 'Fiona Shaw', role: 'finance' })
  store.addExpense({
    ownerId: 'ada',
    description: 'Train to the client in Lyon',
    amountCents: 12_850,
    currency: 'EUR',
    status: 'approved',
    submittedAt: '2026-11-02T09:00:00Z',
    decidedBy: 'max'
  })
  store.addExpense({
    ownerId: 'ada',
    description: 'Conference ticket',
    amountCents: 39_900,
    currency: 'GBP',
    status: 'submitted',
    submittedAt: '2026-11-05T14:30:00Z',
    decidedBy: null
  })
  return store
}
