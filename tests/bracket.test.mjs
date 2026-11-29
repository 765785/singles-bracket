import test from 'node:test'
import assert from 'node:assert/strict'
import { draw, parseRoster } from '../scripts/draw.mjs'
import { buildRounds, planScore } from '../supabase/functions/_shared/bracket.mjs'
import { createApi } from '../supabase/functions/_shared/api.mjs'

test('导入时按表头取姓名和性别并丢弃其他列', () => {
  assert.deepEqual(parseRoster('电话\t性别\t姓名\r\n13800000000\t男\t张三\r\n13900000000\t女\t李四'), { men: ['张三'], women: ['李四'] })
  assert.throws(() => parseRoster('姓名\t性别\n张三\t男\n张三\t男'), /3/)
  assert.throws(() => parseRoster('13800000000\t男'), /1/)
})

test('任意人数每轮最大配对，12 人全程仅三强轮轮空', () => {
  for (let size = 0; size <= 65; size++) {
    const names = Array.from({ length: size }, (_, index) => '选手 ' + index)
    const slots = draw(names)
    assert.deepEqual([...slots].sort(), [...names].sort())
    let entrants = size
    const results = {}
    const shape = buildRounds(slots)
    for (let index = 0; index < shape.length; index++) {
      const round = buildRounds(slots, results)[index]
      assert.equal(round.length, Math.ceil(entrants / 2))
      assert.equal(round.filter(match => match.playable).length, Math.floor(entrants / 2))
      assert.equal(round.filter(match => match.bye).length, entrants % 2)
      for (const match of round.filter(match => !match.bye)) results[match.id] = match.players[0]
      entrants = round.length
    }
    assert.equal(Object.keys(results).length, Math.max(0, size - 1))
    if (size === 12) {
      assert.deepEqual(shape.map(round => round.length), [6, 3, 2, 1])
      assert.deepEqual(shape.map(round => round.filter(match => match.bye).length), [0, 0, 1, 0])
    }
  }
})

test('更正赛果穿过轮空路线并撤销决赛，自动晋级席位无需人工录入', () => {
  const slots = Array.from({ length: 12 }, (_, index) => '选手 ' + index)
  const results = {}
  for (let index = 0; index < 4; index++) {
    for (const match of buildRounds(slots, results)[index]) if (!match.bye) results[match.id] = match.players[0]
  }
  const state = { groups: { men: { slots, results } } }
  const original = buildRounds(slots, results)
  assert.throws(() => planScore(state, 'men', '3-2', null))
  const { groups, affected } = planScore(state, 'men', '2-3', original[1][2].players[1])
  assert.deepEqual(affected.map(item => item.id), ['3-2', '4-1'])
  assert.equal(affected[0].winner, null)
  const updated = buildRounds(slots, groups.men.results)
  assert.equal(updated[3][0].players[1], original[1][2].players[1])
  assert.equal(updated[3][0].winner, null)
})

const fixture = () => ({
  revision: 1,
  groups: {
    men: { slots: ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛'],
      results: { '1-1': '甲', '1-2': '丙', '1-3': '戊', '1-4': '庚', '2-1': '丙', '2-2': '戊', '3-1': '戊' } },
    women: { slots: ['亥', '子'], results: {} },
  },
})

test('更正只撤销受影响的后续场次，即使下轮原胜者来自另一侧', () => {
  const original = fixture()
  const plan = planScore(original, 'men', '1-1', '乙')
  assert.deepEqual(plan.affected.map(match => [match.id, match.winner]), [['2-1', '丙'], ['3-1', '戊']])
  assert.deepEqual(plan.groups.men.results, { '1-1': '乙', '1-2': '丙', '1-3': '戊', '1-4': '庚', '2-2': '戊' })
  assert.equal(plan.groups.women, original.groups.women)
  assert.throws(() => planScore(original, 'men', '1-1', '己'))
  const undo = planScore(original, 'men', '1-1', null)
  assert.deepEqual(buildRounds(undo.groups.men.slots, undo.groups.men.results)[1][0].players, [null, '丙'])
})

test('公开读取、拒绝未经授权的写入、拒绝过期版本和并发覆盖', async () => {
  let state = fixture()
  const handler = createApi({
    read: async () => state,
    update: async (revision, groups) => state.revision === revision ? (state = { revision: revision + 1, groups }) : null,
    isStaff: async token => token === 'staff',
    signIn: async password => password === 'correct' ? { token: 'staff', lifetime: 3600 } : null,
  })
  const post = (body, token) => handler(new Request('http://localhost', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: token ? { Authorization: 'Bearer ' + token } : {},
  }))
  const score = { action: 'save', winner: '乙', division: 'men', id: '1-1', revision: 1, confirmed: true }
  assert.equal((await handler(new Request('http://localhost'))).status, 200)
  assert.equal((await post(score)).status, 401)
  assert.equal((await post(score, 'invalid')).status, 401)
  assert.equal((await post({ action: 'login', password: 'wrong' })).status, 401)
  assert.equal((await (await post({ action: 'login', password: 'correct' })).json()).token, 'staff')
  assert.equal((await post({ ...score, confirmed: false }, 'staff')).status, 422)
  const preview = await post({ ...score, action: 'preview' }, 'staff')
  assert.equal((await preview.json()).affected.length, 2)
  assert.equal(state.revision, 1)
  const writes = await Promise.all([post(score, 'staff'), post({ ...score, winner: null }, 'staff')])
  assert.deepEqual(writes.map(response => response.status).sort(), [200, 409])
  assert.equal((await post(score, 'staff')).status, 409)
})


test('识别 Markdown 表头及分隔行，只保留姓名和性别', () => {
  const table = '| 联系电话 | 姓名 | 性别 |\n| --- | :--- | --: |\n| 00000000000 | 测试甲 | 女 |\n| 00000000000 | 测试乙 | 男 |'
  assert.deepEqual(parseRoster(table), { men: ['测试乙'], women: ['测试甲'] })
  assert.throws(() => parseRoster(table + '\n| 00000000000 | 测试丙 | 不明 |'), /5/)
  assert.deepEqual(parseRoster('姓名 | 性别\n--- | --\n测试乙 | 男'), { men: ['测试乙'], women: [] })
})
