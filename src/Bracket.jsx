import React from 'react'
import { buildRounds, roundName } from '../supabase/functions/_shared/bracket.mjs'

function Match({ match, writable, onSelect }) {
  const { id, players, winner, bye, byeSide, playable } = match
  const label = bye ? (winner ? '轮空晋级' : '预定轮空席位') : winner ? '已结束' : playable ? '待录入' : '等待晋级'
  const canSelect = writable && playable
  const names = players.map((player, index) => player ?? (index === byeSide ? '轮空' : '待定'))
  const rows = names.map((name, index) => (
    <span className={'player ' + (players[index] && players[index] === winner ? 'winner' : !players[index] ? 'pending' : '')} key={index}>
      <span>{name}</span>{players[index] && players[index] === winner && <span className="advance">{bye ? '晋级' : '胜'}</span>}
    </span>
  ))
  return (
    <article className="match">
      <div className="match-meta"><span>{bye ? '晋级席位 ' + id : '第 ' + id + ' 场'}</span><span>{label}</span></div>
      {canSelect ? (
        <button className="players editable" type="button" onClick={() => onSelect(match)}
          aria-label={`第 ${id} 场 ${names.join(' 对 ')} ${winner ? '更正赛果' : '录入胜者'}`}>{rows}</button>
      ) : <div className="players">{rows}</div>}
    </article>
  )
}

export function Bracket({ group, round, onRound, writable, onSelect }) {
  const rounds = buildRounds(group.slots, group.results)
  if (!rounds.length) return <div className="board empty">{group.slots[0] ? `本组仅 ${group.slots[0]} 参赛，暂无对阵。` : '本组签表待发布。'}</div>
  const final = rounds.at(-1)[0]
  const champion = final.winner
  const runnerUp = champion && final.players.find(player => player !== champion)
  const activeRound = Math.min(round, rounds.length - 1)
  const centers = []
  const rowHeight = 118
  rounds.forEach((matches, index) => {
    const previous = centers[index - 1]
    centers.push(matches.map((_, position) => {
      if (!previous) return (position + 0.5) * rowHeight
      const left = previous[position * 2]
      const right = previous[position * 2 + 1] ?? left
      return (left + right) / 2
    }))
  })
  return (
    <section className="board" aria-label="比赛签表">
      <div className="round-tabs" aria-label="查看轮次">
        {rounds.map((matches, index) => (
          <button key={index} className={activeRound === index ? 'active' : ''} aria-pressed={activeRound === index} onClick={() => onRound(index)}>{roundName(matches)}</button>
        ))}
      </div>
      <div className="tree" style={{ '--columns': rounds.length }}>
        {rounds.map((matches, index) => (
          <section className={'round ' + (index === activeRound ? 'current-round' : '')} key={index}>
            <h2>{roundName(matches)}</h2>
            <div className="round-matches" style={{ '--round-height': `${rounds[0].length * rowHeight}px` }}>
              {matches.map((match, position) => {
                const center = centers[index][position]
                const parent = centers[index + 1]?.[Math.floor(position / 2)] ?? center
                const geometry = {
                  '--match-top': center + 'px',
                  '--branch-top': Math.min(0, parent - center) + 'px',
                  '--branch-height': Math.abs(parent - center) + 'px',
                }
                return <div className="match-cell" style={geometry} key={match.id}><Match match={match} writable={writable} onSelect={onSelect} /></div>
              })}
            </div>
          </section>
        ))}
      </div>
      {champion && <div className="champion">冠军 <strong>{champion}</strong>{runnerUp && <span className="runner-up">亚军 <strong>{runnerUp}</strong></span>}</div>}
    </section>
  )
}
