import { timingSafeEqual, randomUUID } from 'node:crypto'
import { createApi } from '../supabase/functions/_shared/api.mjs'

export function demoApi(env) {
  let state = {
    revision: 0,
    drawnAt: null,
    groups: {
      men: { slots: [], results: {} },
      women: { slots: [], results: {} },
    },
  }
  const sessions = new Map()
  function matches(input, expected) {
    if (typeof input !== 'string' || !expected) return false
    const left = Buffer.from(input)
    const right = Buffer.from(expected)
    return left.length === right.length && timingSafeEqual(left, right)
  }
  const handle = createApi({
    read: async () => state,
    update: async (revision, groups, drawnAt) => revision === state.revision ? (state = { ...state, revision: revision + 1, groups, ...(drawnAt && { drawnAt }) }) : null,
    verifyRosterCodes: async (first, second) => matches(first, env.DEMO_STAFF_CODE) && matches(second, env.DEMO_ROSTER_CODE),
    signIn: async password => {
      if (!matches(password, env.DEMO_STAFF_CODE)) return null
      for (const [token, expires] of sessions) if (expires <= Date.now()) sessions.delete(token)
      const token = randomUUID()
      sessions.set(token, Date.now() + 3600000)
      return { token, lifetime: 3600 }
    },
    isStaff: async token => sessions.get(token) > Date.now(),
  })
  return async (req, res) => {
    const chunks = []
    let size = 0
    for await (const chunk of req) {
      size += chunk.length
      if (size > 850_000) {
        res.writeHead(413).end()
        return
      }
      chunks.push(chunk)
    }
    const response = await handle(new Request('http://localhost/demo-api', {
      method: req.method,
      headers: req.headers,
      body: size ? Buffer.concat(chunks) : undefined,
    }))
    res.writeHead(response.status, Object.fromEntries(response.headers))
    res.end(await response.text())
  }
}
