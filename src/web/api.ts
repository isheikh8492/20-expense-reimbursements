import type { CurrencyTotal, Expense, Page, User } from '../shared/types'

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message)
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init)
  const body = await response.json()
  if (!response.ok) throw new ApiError(response.status, body?.error ?? 'Something went wrong')
  return body as T
}

export const getMe = () => call<User>('/api/me')

export const getAmountOwed = () => call<CurrencyTotal[]>('/api/expenses/owed')

export const listExpenses = (cursor: string | null) =>
  call<Page<Expense>>(`/api/expenses${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`)

export const approveExpense = (id: string) =>
  call<Expense>(`/api/expenses/${encodeURIComponent(id)}/approve`, { method: 'POST' })

export const rejectExpense = (id: string) =>
  call<Expense>(`/api/expenses/${encodeURIComponent(id)}/reject`, { method: 'POST' })

export const reimburseExpense = (id: string) =>
  call<Expense>(`/api/expenses/${encodeURIComponent(id)}/reimburse`, { method: 'POST' })
