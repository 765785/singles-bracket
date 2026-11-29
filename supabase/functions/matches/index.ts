import { timingSafeEqual } from 'node:crypto'
import { createApi } from '../_shared/api.mjs'

const url = Deno.env.get('SUPABASE_URL')
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const authKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
const email = Deno.env.get('STAFF_EMAIL') ?? ''
const staffId = Deno.env.get('STAFF_USER_ID')
const row = '/rest/v1/singles_bracket?id=eq.1&select=revision,groups,drawnAt'
const database = (path: string, init: RequestInit = {}) => fetch(url + path, {
  ...init,
  headers: { apikey: serviceKey, Authorization: 'Bearer ' + serviceKey, ...init.headers },
})
const auth = (path: string, init: RequestInit) => fetch(url + '/auth/v1/' + path, {
  ...init,
  headers: { apikey: authKey, ...init.headers },
})

const signInCode = Deno.env.get('STAFF_CODE') ?? ''
const rosterCode = Deno.env.get('ROSTER_CODE') ?? ''
const authPassword = Deno.env.get('STAFF_AUTH_PASSWORD') ?? ''

function codeMatches(input: unknown, expected: string) {
  if (typeof input !== 'string' || input.length > 512 || !expected) return false
  const encoder = new TextEncoder()
  const left = encoder.encode(input)
  const right = encoder.encode(expected)
  return left.length === right.length && timingSafeEqual(left, right)
}

async function canAttempt(scope: string) {
  const response = await database('/rest/v1/rpc/singles_allow_auth_attempt', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_scope: scope }),
  })
  if (!response.ok) throw new Error('Attempt limit unavailable')
  return (await response.json()) === true
}

Deno.serve(createApi({
  origin: Deno.env.get('SITE_ORIGIN'),
  async read() {
    const response = await database(row)
    if (!response.ok) throw new Error('Database read failed')
    const [state] = await response.json()
    return state
  },
  async update(revision: number, groups: object, drawnAt?: string) {
    const response = await database(row + '&revision=eq.' + revision, {
      method: 'PATCH',
      headers: { Prefer: 'return=representation', 'Content-Type': 'application/json' },
      body: JSON.stringify({ revision: revision + 1, groups, ...(drawnAt && { drawnAt }) }),
    })
    if (!response.ok) throw new Error('Database write failed')
    const [state] = await response.json()
    return state
  },
  async verifyRosterCodes(first: unknown, second: unknown) {
    if (!await canAttempt('roster')) return { limited: true }
    const firstMatches = codeMatches(first, signInCode)
    const secondMatches = codeMatches(second, rosterCode)
    return firstMatches && secondMatches
  },
  async signIn(password: string) {
    if (!email || !staffId || !signInCode || !authPassword) throw new Error('Staff login is not configured')
    if (!await canAttempt('login')) return { limited: true }
    if (!codeMatches(password, signInCode)) return null
    const response = await auth('token?grant_type=password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: authPassword }),
    })
    if (response.status === 429) return { limited: true }
    if (response.status === 400 || response.status === 401) return null
    if (!response.ok) throw new Error('Authentication failed')
    const session = await response.json()
    return session.user.id === staffId ? { token: session.access_token, lifetime: session.expires_in } : null
  },
  async isStaff(token: string) {
    if (!staffId) return false
    const response = await auth('user', { headers: { Authorization: 'Bearer ' + token } })
    return response.ok && (await response.json()).id === staffId
  },
}))
