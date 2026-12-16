import { describe, expect, it } from 'vitest'
import { createHandler } from './handlers'
import { Store } from './store'

function setup() {
  const store = new Store()
  store.addUser({ id: 'ada', name: 'Ada', role: 'employee' })
  store.addUser({ id: 'bob', name: 'Bob', role: 'employee' })
  store.addUser({ id: 'max', name: 'Max', role: 'manager' })
  const handle = createHandler(store)
  const expense = (ownerId: string, submittedAt: string) =>
    store.addExpense({
      ownerId,
      description: 'Taxi',
      amountCents: 2_000,
      currency: 'EUR',
      status: 'submitted',
      submittedAt,
      decidedBy: null
    })
  return { store, handle, expense }
}

describe('GET /api/expenses', () => {
  it('shows employees their own expenses, and managers everyone’s, newest first', () => {
    const { handle, expense } = setup()
    const older = expense('ada', '2026-11-01T10:00:00Z')
    const newer = expense('bob', '2026-11-02T10:00:00Z')
    const asAda = handle({ method: 'GET', url: '/api/expenses', userId: 'ada' })
    expect((asAda.body as { items: { id: string }[] }).items.map((item) => item.id)).toEqual([older.id])
    const asMax = handle({ method: 'GET', url: '/api/expenses', userId: 'max' })
    expect((asMax.body as { items: { id: string }[] }).items.map((item) => item.id)).toEqual([
      newer.id,
      older.id
    ])
  })

  it('pages 25 at a time', () => {
    const { handle, expense } = setup()
    for (let day = 1; day <= 30; day++) expense('ada', `2026-10-${String(day).padStart(2, '0')}T10:00:00Z`)
    const first = handle({ method: 'GET', url: '/api/expenses', userId: 'max' }).body as {
      items: unknown[]
      nextCursor: string | null
    }
    expect(first.items).toHaveLength(25)
    const second = handle({
      method: 'GET',
      url: `/api/expenses?cursor=${first.nextCursor}`,
      userId: 'max'
    }).body as { items: unknown[]; nextCursor: string | null }
    expect(second.items).toHaveLength(5)
    expect(second.nextCursor).toBeNull()
  })

  it('refuses anyone signed out', () => {
    const { handle } = setup()
    expect(handle({ method: 'GET', url: '/api/expenses' }).status).toBe(403)
  })
})

describe('GET /api/expenses/owed', () => {
  const request = { method: 'GET', url: '/api/expenses/owed' }

  it('sums approved expenses across pages in their original currencies', () => {
    const { store, handle, expense } = setup()
    store.addUser({ id: 'fiona', name: 'Fiona', role: 'finance' })
    const submitted = expense('ada', '2026-11-01T10:00:00Z')
    for (let i = 0; i < 26; i++) {
      store.addExpense({ ...submitted, status: 'approved', decidedBy: 'max' })
    }
    store.addExpense({ ...submitted, currency: 'GBP', amountCents: 335, status: 'approved' })
    store.addExpense({ ...submitted, status: 'rejected' })
    store.addExpense({ ...submitted, status: 'reimbursed' })

    expect(handle({ ...request, userId: 'fiona' })).toEqual({
      status: 200,
      body: [
        { currency: 'EUR', amountCents: 52_000 },
        { currency: 'GBP', amountCents: 335 }
      ]
    })
  })

  it('restricts the summary to finance', () => {
    const { handle } = setup()
    for (const userId of ['ada', 'max', undefined]) {
      expect(handle({ ...request, userId }).status).toBe(403)
    }
  })
})

describe('POST /api/expenses/:id/approve and /reject', () => {
  it('lets a manager approve or reject a submitted expense, once', () => {
    const { handle, expense } = setup()
    const taxi = expense('ada', '2026-11-01T10:00:00Z')
    const approved = handle({ method: 'POST', url: `/api/expenses/${taxi.id}/approve`, userId: 'max' })
    expect(approved).toMatchObject({ status: 200, body: { status: 'approved', decidedBy: 'max' } })
    expect(handle({ method: 'POST', url: `/api/expenses/${taxi.id}/reject`, userId: 'max' }).status).toBe(409)
  })

  it("doesn't let employees decide, nor anyone decide on their own expense", () => {
    const { store, handle, expense } = setup()
    store.addUser({ id: 'mia', name: 'Mia', role: 'manager' })
    const taxi = expense('ada', '2026-11-01T10:00:00Z')
    expect(handle({ method: 'POST', url: `/api/expenses/${taxi.id}/approve`, userId: 'bob' }).status).toBe(403)
    const own = expense('mia', '2026-11-01T10:00:00Z')
    expect(handle({ method: 'POST', url: `/api/expenses/${own.id}/approve`, userId: 'mia' }).status).toBe(403)
  })
})

describe('POST /api/expenses/:id/reimburse', () => {
  it('records one payout even when finance sends the request multiple times', () => {
    const { store, handle, expense } = setup()
    store.addUser({ id: 'fiona', name: 'Fiona', role: 'finance' })
    const taxi = expense('ada', '2026-11-01T10:00:00Z')

    const approved = handle({
      method: 'POST',
      url: `/api/expenses/${taxi.id}/approve`,
      userId: 'max'
    })
    expect(approved.status).toBe(200)

    const request = {
      method: 'POST',
      url: `/api/expenses/${taxi.id}/reimburse`,
      userId: 'fiona'
    }
    const first = handle(request)

    expect(first).toMatchObject({
      status: 200,
      body: { id: taxi.id, status: 'reimbursed', decidedBy: 'max' }
    })
    expect(store.payouts).toHaveLength(1)
    expect(store.payouts[0]).toMatchObject({
      expenseId: taxi.id,
      payeeId: 'ada',
      amountCents: 2_000,
      currency: 'EUR',
      paidBy: 'fiona'
    })

    const second = handle(request)
    expect(second.status).toBe(409)
    expect(store.payouts).toHaveLength(1)
  })

  it('refuses reimbursement by a manager or employee and leaves the ledger empty', () => {
    const { store, handle, expense } = setup()
    const taxi = expense('ada', '2026-11-01T10:00:00Z')
    const url = `/api/expenses/${taxi.id}`

    const approval = handle({ method: 'POST', url: `${url}/approve`, userId: 'max' })
    expect(approval.status).toBe(200)

    for (const userId of ['max', 'ada']) {
      const response = handle({ method: 'POST', url: `${url}/reimburse`, userId })
      expect(response.status).toBe(403)
      expect(store.expenses.get(taxi.id)?.status).toBe('approved')
      expect(store.payouts).toHaveLength(0)
    }
  })

  it('refuses to reimburse a submitted or rejected expense', () => {
    const { store, handle, expense } = setup()
    store.addUser({ id: 'fiona', name: 'Fiona', role: 'finance' })
    const taxi = expense('ada', '2026-11-01T10:00:00Z')
    const url = `/api/expenses/${taxi.id}`
    const request = { method: 'POST', url: `${url}/reimburse`, userId: 'fiona' }

    // The taxi starts out submitted.
    expect(handle(request).status).toBe(409)
    expect(taxi.status).toBe('submitted')
    expect(store.payouts).toHaveLength(0)

    // Max rejects it, then Fiona tries again.
    expect(handle({ method: 'POST', url: `${url}/reject`, userId: 'max' }).status).toBe(200)
    expect(handle(request).status).toBe(409)
    expect(taxi.status).toBe('rejected')
    expect(store.payouts).toHaveLength(0)
  })
})
