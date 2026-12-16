import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Store } from '../server/store'
import { installTestServer } from '../test-server'
import { ExpensesPage } from './ExpensesPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function setup(userId: string) {
  const store = new Store()
  store.addUser({ id: 'ada', name: 'Ada Lovelace', role: 'employee' })
  store.addUser({ id: 'max', name: 'Max Planck', role: 'manager' })
  store.addUser({ id: 'fiona', name: 'Fiona Shaw', role: 'finance' })
  const taxi = store.addExpense({
    ownerId: 'ada',
    description: 'Taxi to the airport',
    amountCents: 4_250,
    currency: 'EUR',
    status: 'submitted',
    submittedAt: '2026-11-03T08:00:00Z',
    decidedBy: null
  })
  const server = installTestServer(store, userId)
  return { store, taxi, server }
}

describe('ExpensesPage', () => {
  it('lists the expenses with their amount and status', async () => {
    setup('ada')
    render(<ExpensesPage />)
    const row = (await screen.findByText('Taxi to the airport')).closest('tr')
    expect(row).not.toBeNull()
    expect(within(row as HTMLElement).getByText('€42.50')).toBeTruthy()
    expect(within(row as HTMLElement).getByText('Waiting for approval')).toBeTruthy()
    // Employees don't decide
    expect(screen.queryByRole('button', { name: /approve/i })).toBeNull()
  })

  it('lets a manager approve, showing what the API answered', async () => {
    const { store, taxi } = setup('max')
    render(<ExpensesPage />)
    await userEvent.click(await screen.findByRole('button', { name: /approve taxi/i }))
    expect(await screen.findByText('Approved')).toBeTruthy()
    expect(store.expenses.get(taxi.id)?.status).toBe('approved')
    expect(screen.queryByRole('region', { name: 'Amount still owed' })).toBeNull()
    expect(screen.queryByRole('button', { name: /reimburse taxi/i })).toBeNull()
  })

  it('lets finance reimburse an approved expense from the page', async () => {
    const { store, taxi } = setup('fiona')
    render(<ExpensesPage />)

    const approve = await screen.findByRole('button', { name: /approve taxi/i })
    const summary = within(screen.getByRole('region', { name: 'Amount still owed' }))
    expect(await summary.findByText('Nothing owed')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /reimburse taxi/i })).toBeNull()
    await userEvent.click(approve)
    expect(await summary.findByText('€42.50')).toBeTruthy()
    await userEvent.click(await screen.findByRole('button', { name: /reimburse taxi/i }))

    expect(await screen.findByText('Reimbursed')).toBeTruthy()
    expect(await summary.findByText('Nothing owed')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /reimburse taxi/i })).toBeNull()
    expect(store.payouts).toHaveLength(1)
    expect(store.payouts[0]).toMatchObject({ expenseId: taxi.id, paidBy: 'fiona' })
  })

  it('loads the next page on demand', async () => {
    const { store } = setup('max')
    for (let day = 1; day <= 26; day++) {
      store.addExpense({
        ownerId: 'ada',
        description: `Lunch ${day}`,
        amountCents: 1_000,
        currency: 'EUR',
        status: 'approved',
        submittedAt: `2026-10-${String(day).padStart(2, '0')}T12:00:00Z`,
        decidedBy: 'max'
      })
    }
    render(<ExpensesPage />)
    await screen.findByText('Taxi to the airport')
    expect(screen.queryByText('Lunch 1')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Load more' }))
    expect(await screen.findByText('Lunch 1')).toBeTruthy()
  })
})
