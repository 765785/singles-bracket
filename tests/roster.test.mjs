import test from 'node:test'
import assert from 'node:assert/strict'
import { createApi } from '../supabase/functions/_shared/api.mjs'

test('首次录入依赖工作人员会话，之后须双密码且只重抽有变化的组', async () => {
  let state = { revision: 0, drawnAt: null, groups: { men: { slots: [], results: {} }, women: { slots: [], results: {} } } }
  const api = createApi({
    read: async () => state,
    update: async (revision, groups, drawnAt) => revision === state.revision ? (state = { revision: revision + 1, groups, ...(drawnAt && { drawnAt }) }) : null,
    isStaff: async token => token === 'staff',
    verifyRosterCodes: async (first, second) => first === 'staff-code' && second === 'roster-code',
  })
  const post = (body, token = 'staff') => api(new Request('http://localhost', { method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: JSON.stringify(body) }))
  const original = '姓名\t性别\t电话\n周甲\t男\t12345678901\n周乙\t男\t12345678902\n孙甲\t女\t12345678903\n孙乙\t女\t12345678904'
  const first = { action: 'saveRoster', revision: 0, roster: original, confirmed: true }
  assert.equal((await post(first, 'visitor')).status, 401)
  let preview = await (await post({ ...first, action: 'previewRoster' })).json()
  assert.equal(preview.replacement, false)
  assert.equal(JSON.stringify(preview).includes('12345678901'), false)
  assert.equal((await post({ ...first, confirmed: false })).status, 422)
  assert.equal((await post(first)).status, 200)
  assert.ok(state.drawnAt)
  assert.equal(JSON.stringify(state).includes('12345678901'), false)
  assert.equal((await post(first)).status, 409)
  for (const [division, winner] of [['men', '周甲'], ['women', '孙甲']]) {
    assert.equal((await post({ action: 'save', revision: state.revision, division, id: '1-1', winner, confirmed: true })).status, 200)
  }
  const oldWomen = state.groups.women
  const save = { action: 'saveRoster', revision: state.revision, roster: original.replace('周乙', '周丙'), confirmed: true }
  preview = await (await post({ ...save, action: 'previewRoster' })).json()
  assert.deepEqual(preview.changes, [{ division: 'men', recorded: 1 }])
  for (const request of [save, { ...save, staffCode: 'staff-code' }, { ...save, rosterCode: 'roster-code' }]) {
    assert.equal((await post(request)).status, 403)
  }
  assert.deepEqual(state.groups.men.results, { '1-1': '周甲' })
  assert.equal((await post({ ...save, staffCode: 'staff-code', rosterCode: 'roster-code' })).status, 200)
  assert.deepEqual(state.groups.men.results, {})
  assert.equal(state.groups.women, oldWomen)
  assert.equal((await post({ ...save, revision: state.revision, roster: save.roster.split('\n').slice(1).reverse().join('\n') })).status, 422)
  const unchanged = save.roster.split('\n')
  assert.equal((await post({ ...save, revision: state.revision, roster: [unchanged[0], ...unchanged.slice(1).reverse()].join('\n') })).status, 422)
})
