const genders = new Map([['男', 'men'], ['男性', 'men'], ['女', 'women'], ['女性', 'women']])

export function parseRoster(raw) {
  if (typeof raw !== 'string' || raw.length > 128_000) throw new Error('名单格式有误或内容过长。')
  const rows = raw.replace(/^\uFEFF/, '').split(/\r?\n/).map((line, index) => ({ line, number: index + 1 })).filter(row => row.line.trim())
  const markdown = !rows[0]?.line.includes('\t') && rows[0]?.line.includes('|')
  const split = line => (markdown
    ? line.trim().replace(/^\||\|$/g, '').split('|')
    : line.split('\t')).map(value => value.trim())
  const first = split(rows[0]?.line ?? '')
  const hasHeader = first.includes('姓名') && first.includes('性别')
  const hasDivider = markdown && rows[1] && split(rows[1].line).length === first.length
    && split(rows[1].line).every(cell => /^:?-{1,}:?$/.test(cell))
  const dataStart = hasHeader ? (hasDivider ? 2 : 1) : 0
  const nameColumn = hasHeader ? first.indexOf('姓名') : 0
  const genderColumn = hasHeader ? first.indexOf('性别') : 1
  const groups = { men: [], women: [] }
  const invalid = []
  for (const { line, number } of rows.slice(dataStart)) {
    const cells = split(line)
    const name = cells[nameColumn]?.normalize()
    const division = genders.get(cells[genderColumn])
    if ((!hasHeader && cells.length !== 2) || !name || !/^[\p{L}\p{M}·・ .'-]{1,48}$/u.test(name) || !division || groups[division].includes(name)) {
      invalid.push(number)
      continue
    }
    groups[division].push(name)
  }
  if (invalid.length) throw new Error(`以下行无法导入（格式错误或同组重名） ${invalid.slice(0, 20).join('、')}${invalid.length > 20 ? ' 等' : ''}`)
  if (!groups.men.length && !groups.women.length) throw new Error('没有可导入的选手。')
  return groups
}

function randomInt(max) {
  const limit = 2 ** 32 - (2 ** 32 % max)
  const sample = new Uint32Array(1)
  do { crypto.getRandomValues(sample) } while (sample[0] >= limit)
  return sample[0] % max
}

function shuffle(items) {
  const result = [...items]
  for (let index = result.length - 1; index > 0; index--) {
    const other = randomInt(index + 1)
    ;[result[index], result[other]] = [result[other], result[index]]
  }
  return result
}

export function draw(names) {
  return shuffle(names)
}

export function rosterPlan(state, roster) {
  const names = parseRoster(roster)
  const changes = Object.entries(names).flatMap(([division, list]) => {
    const old = state.groups[division]
    const previous = old.slots.filter(Boolean)
    const current = new Set(list)
    if (!old.slots.includes(null) && previous.length === list.length && previous.every(name => current.has(name))) return []
    return [{ division, recorded: Object.keys(old.results).length }]
  })
  if (!changes.length) throw new Error('参赛名单没有变化，无需重新抽签。')
  return { names, changes, replacement: Boolean(state.drawnAt || Object.values(state.groups).some(group => group.slots.length)) }
}
