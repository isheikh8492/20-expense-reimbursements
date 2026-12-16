import type { Payout, StoredExpense, Store } from './store'

// Adds a row to the payout ledger. Finance's bank export sends every row in it to the bank
// at the end of the day, as one transfer each: a row is money leaving the company.
export function recordPayout(store: Store, expense: StoredExpense, paidBy: string, paidAt: string) {
  const payout: Payout = {
    expenseId: expense.id,
    payeeId: expense.ownerId,
    amountCents: expense.amountCents,
    currency: expense.currency,
    paidBy,
    paidAt
  }
  store.payouts.push(payout)
  return payout
}
