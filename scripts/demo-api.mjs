import { timingSafeEqual, randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { homedir } from 'node:os'
import { publishBracket } from './publish-bracket.mjs'
import { createApi } from '../supabase/functions/_shared/api.mjs'

export function demoApi(env) {
  const stateFile = resolve(env.DEMO_STATE_FILE || resolve(process.env.LOCALAPPDATA || homedir(), 'SinglesBracket', 'bracket.json'))
  let state = {
    revision: 0,
    drawnAt: null,
    groups: {
      men: { slots: [], results: {} },
      women: { slots: [], results: {} },
    },
  }
  try { state = JSON.parse(readFileSync(stateFile, 'utf8')) }
  catch (error) { if (error.code !== 'ENOENT') throw error }
  const sessions = new Map()
  let publishing = false
  function matches(input, expected) {
    if (typeof input !== 'string' || !expected) return false
    const left = Buffer.from(input)
    const right = Buffer.from(expected)
    return left.length === right.length && timingSafeEqual(left, right)
  }
  const handle = createApi({
    read: async () => state,
    update: async (revision, groups, drawnAt) => {
      if (revision !== state.revision) return null
      const next = { ...state, revision: revision + 1, groups, ...(drawnAt && { drawnAt }) }
      mkdirSync(dirname(stateFile), { recursive: true })
      const temporary = stateFile + '.' + randomUUID() + '.tmp'
      try {
        writeFileSync(temporary, JSON.stringify(next) + '\n', { flag: 'wx' })
        renameSync(temporary, stateFile)
      } finally { rmSync(temporary, { force: true }) }
      state = next
      return next
    },
    publish: async snapshot => {
      if (publishing) return false
      publishing = true
      try { await publishBracket(snapshot); return true }
      finally { publishing = false }
    },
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
    if (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host) {
      res.writeHead(403).end()
      return
    }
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
