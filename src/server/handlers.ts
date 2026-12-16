import { HttpError } from './errors'
import { approveExpense, getAmountOwed, listExpenses, reimburseExpense, rejectExpense, requireUser } from './expenses'
import type { Store } from './store'

export type ApiRequest = {
  method: string
  // Path with its query string, e.g. /api/expenses?cursor=exp_3
  url: string
  // Set by the authentication middleware from the session; missing when signed out
  userId?: string
  body?: unknown
}

export type ApiResponse = { status: number; body: unknown }

// The API's routes. Each one parses the request, calls a rule and shapes the response.
// `now` is the clock, for anything that records when it happened.
export function createHandler(store: Store, now: () => Date = () => new Date()) {
  return function handle(request: ApiRequest): ApiResponse {
    try {
      const url = new URL(request.url, 'http://api.local')
      const user = requireUser(store, request.userId)
      const action = url.pathname.match(/^\/api\/expenses\/([^/]+)\/([a-z-]+)$/)

      if (request.method === 'GET' && url.pathname === '/api/me') {
        return { status: 200, body: user }
      }
      if (request.method === 'GET' && url.pathname === '/api/expenses') {
        return { status: 200, body: listExpenses(store, user, url.searchParams.get('cursor')) }
      }
      if (request.method === 'GET' && url.pathname === '/api/expenses/owed') {
        return { status: 200, body: getAmountOwed(store, user) }
      }
      if (request.method === 'POST' && action?.[2] === 'approve') {
        return { status: 200, body: approveExpense(store, user, action[1] ?? '') }
      }
      if (request.method === 'POST' && action?.[2] === 'reject') {
        return { status: 200, body: rejectExpense(store, user, action[1] ?? '') }
      }
      if (request.method === 'POST' && action?.[2] === 'reimburse') {
        return { status: 200, body: reimburseExpense(store, user, action[1] ?? '', now().toISOString()) }
      }
      return { status: 404, body: { error: 'Not found' } }
    } catch (error) {
      if (error instanceof HttpError) return { status: error.status, body: { error: error.message } }
      throw error
    }
  }
}
