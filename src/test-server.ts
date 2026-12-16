import { vi } from 'vitest'
import { createHandler } from './server/handlers'
import type { Store } from './server/store'

// Sends the page's fetch calls to the real handlers, as the signed-in user, the way the HTTP
// server does in production. Returns every request made, to check what the page asked for.
export function installTestServer(store: Store, userId: string, now = () => new Date('2026-11-10T12:00:00Z')) {
  const handle = createHandler(store, now)
  const requests: { method: string; url: string }[] = []
  vi.stubGlobal('fetch', async (input: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET'
    requests.push({ method, url: input })
    const response = handle({
      method,
      url: input,
      userId,
      body: init.body ? JSON.parse(String(init.body)) : undefined
    })
    return new Response(JSON.stringify(response.body), {
      status: response.status,
      headers: { 'content-type': 'application/json' }
    })
  })
  return { requests }
}
