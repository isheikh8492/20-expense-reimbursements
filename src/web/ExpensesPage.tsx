import { useEffect, useState } from 'react'
import type { Expense, User } from '../shared/types'
import { ApiError, approveExpense, getAmountOwed, getMe, listExpenses, reimburseExpense, rejectExpense } from './api'
import { formatDate, formatMoney } from './format'

const STATUS_LABELS: Record<Expense['status'], string> = {
  submitted: 'Waiting for approval',
  approved: 'Approved',
  rejected: 'Rejected',
  reimbursed: 'Reimbursed'
}

// The expenses the user can see, newest first, with "Load more" for the next page. Managers
// and finance approve or reject submitted ones from here.
export function ExpensesPage() {
  const [me, setMe] = useState<User | null>(null)
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [owedText, setOwedText] = useState('Loading…')
  const [owedRevision, setOwedRevision] = useState(0)

  useEffect(() => {
    Promise.all([getMe(), listExpenses(null)])
      .then(([user, page]) => {
        setMe(user)
        setExpenses(page.items)
        setNextCursor(page.nextCursor)
      })
      .catch(() => setError('The expenses could not be loaded. Reload the page.'))
  }, [])

  useEffect(() => {
    if (me?.role !== 'finance') return
    let current = true
    setOwedText('Loading…')
    getAmountOwed()
      .then((totals) => {
        if (current) {
          const amounts = totals.map(({ amountCents, currency }) => formatMoney(amountCents, currency))
          setOwedText(amounts.join(' · ') || 'Nothing owed')
        }
      })
      .catch(() => {
        if (current) setOwedText('Amount unavailable. Reload to try again.')
      })
    return () => { current = false }
  }, [me, owedRevision])

  const loadMore = async () => {
    if (!nextCursor) return
    try {
      const page = await listExpenses(nextCursor)
      setExpenses((current) => [...current, ...page.items])
      setNextCursor(page.nextCursor)
    } catch {
      setError('More expenses could not be loaded. Try again.')
    }
  }

  // Shows the expense as the API answered
  const act = async (id: string, action: (id: string) => Promise<Expense>) => {
    setBusy(id)
    setError(null)
    try {
      const updated = await action(id)
      setExpenses((current) => current.map((expense) => (expense.id === id ? updated : expense)))
      if (updated.status === 'approved' || updated.status === 'reimbursed') {
        setOwedRevision((revision) => revision + 1)
      }
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'That did not work. Try again.')
    } finally {
      setBusy(null)
    }
  }

  if (!me) return <p>{error ?? 'Loading…'}</p>
  const decides = me.role !== 'employee'

  return (
    <main>
      <h1>Expenses</h1>
      {me.role === 'finance' && (
        <section aria-label="Amount still owed">
          <h2>Amount still owed</h2>
          <p aria-live="polite">{owedText}</p>
        </section>
      )}
      {error && <p role="alert">{error}</p>}
      <table>
        <thead>
          <tr>
            <th>Submitted</th>
            <th>Who</th>
            <th>What</th>
            <th>Amount</th>
            <th>Status</th>
            {decides && <th>Actions</th>}
          </tr>
        </thead>
        <tbody>
          {expenses.map((expense) => (
            <tr key={expense.id}>
              <td>{formatDate(expense.submittedAt)}</td>
              <td>{expense.ownerName}</td>
              <td>{expense.description}</td>
              <td>{formatMoney(expense.amountCents, expense.currency)}</td>
              <td>{STATUS_LABELS[expense.status]}</td>
              {decides && (
                <td>
                  {expense.status === 'submitted' && expense.ownerId !== me.id && (
                    <>
                      <button
                        type="button"
                        aria-label={`Approve ${expense.description}`}
                        disabled={busy === expense.id}
                        onClick={() => act(expense.id, approveExpense)}
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        aria-label={`Reject ${expense.description}`}
                        disabled={busy === expense.id}
                        onClick={() => act(expense.id, rejectExpense)}
                      >
                        Reject
                      </button>
                    </>
                  )}
                  {me.role === 'finance' && expense.status === 'approved' && (
                    <button
                      type="button"
                      aria-label={`Reimburse ${expense.description}`}
                      disabled={busy === expense.id}
                      onClick={() => act(expense.id, reimburseExpense)}
                    >
                      Reimburse
                    </button>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {nextCursor && (
        <button type="button" onClick={loadMore}>
          Load more
        </button>
      )}
    </main>
  )
}
