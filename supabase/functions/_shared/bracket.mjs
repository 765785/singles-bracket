export const divisions = { men: '男子单打', women: '女子单打' }

export function roundName(matches) {
  const count = matches.length
  const entrants = count * 2 - matches.filter(match => match.bye).length
  if (count === 1) return '决赛'
  if (count === 2 && entrants === 4) return '半决赛'
  return entrants + ' 进 ' + count
}

export function buildRounds(slots, results = {}) {
  if (slots.length < 2) return []
  const rounds = []
  let entrants = slots.map(name => name ?? null)
  for (let round = 0; entrants.length > 1; round++) {
    const matches = []
    for (let index = 0; index < Math.ceil(entrants.length / 2); index++) {
      const id = `${round + 1}-${index + 1}`
      const players = entrants.slice(index * 2, index * 2 + 2)
      const byeSide = players.length === 1 ? 1 : round === 0 ? players.indexOf(null) : -1
      if (players.length === 1) players.push(null)
      const bye = byeSide !== -1
      const playable = !bye && players.every(Boolean)
      const winner = bye ? players[1 - byeSide] : playable ? players.find(player => player === results[id]) : null
      matches.push({ id, players, bye, byeSide, playable, winner: winner ?? null })
    }
    rounds.push(matches)
    entrants = matches.map(match => match.winner)
  }
  return rounds
}

export function planScore(state, division, id, winner) {
  if (!Object.hasOwn(divisions, division)) throw new Error('组别无效。')
  const current = state.groups[division]
  const rounds = buildRounds(current.slots, current.results)
  const round = rounds.findIndex(matches => matches.some(match => match.id === id))
  const index = rounds[round]?.findIndex(match => match.id === id) ?? -1
  const match = rounds[round]?.[index]
  if (!match?.playable) throw new Error('该场次还无法录入。')
  if (winner !== null && !match.players.includes(winner)) throw new Error('请选择本场选手。')
  if (winner === match.winner) throw new Error('赛果没有变化。')
  const results = { ...current.results }
  const affected = []
  if (winner === null) delete results[id]
  else results[id] = winner

  let nextIndex = index
  let previousWinner = match.winner
  let nextWinner = winner
  for (let nextRound = round + 1; nextRound < rounds.length && previousWinner !== nextWinner; nextRound++) {
    nextIndex = Math.floor(nextIndex / 2)
    const next = rounds[nextRound][nextIndex]
    affected.push({ id: next.id, round: roundName(rounds[nextRound]), players: next.players, byeSide: next.byeSide, winner: next.bye ? null : next.winner })
    delete results[next.id]
    previousWinner = next.winner
    if (!next.bye) nextWinner = null
  }
  return { affected, groups: { ...state.groups, [division]: { ...current, results } } }
}
