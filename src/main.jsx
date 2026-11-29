import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { buildRounds, divisions } from '../supabase/functions/_shared/bracket.mjs'
import { Bracket } from './Bracket.jsx'
import { Dialog, Login } from './Dialogs.jsx'
import { RosterDialog } from './RosterDialog.jsx'
import { hasBracketService, request } from './client.js'
import './style.css'

const demo = import.meta.env.DEV && !import.meta.env.VITE_BRACKET_API

function Guide({ group, drawnAt }) {
  const count = group?.slots.filter(Boolean).length ?? 0
  const byes = group ? buildRounds(group.slots).flat().filter(match => match.bye).length : 0
  return <aside className="guide">
    <section>
      <h2>抽签规则</h2>
      <div className="guide-body">
        {count > 1 && <p className="draw-info">{count} 人参赛 · 全程 {byes} 次轮空</p>}
        <ol>
          <li>男、女组各自随机打乱名单，抽签时就固定各轮的晋级路线与轮空席位。</li>
          <li>每轮尽量两两配对。人数为偶数时全员上场，人数为奇数时仅一人轮空，直接晋级。</li>
          <li>所有人查看同一份签表。名单如有变更，受影响的组须经双密码确认后重新抽签。</li>
        </ol>
        {drawnAt && <p className="draw-time">名单最近更新时间 {new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Shanghai' }).format(new Date(drawnAt))}（北京时间）</p>}
      </div>
    </section>
    <section>
      <h2>赛果录入</h2>
      <div className="guide-body">
        <p>访客可查看已发布的签表。工作人员在本地登录后录入赛果，并发布更新。</p>
        <ol>
          <li>登录后，点开双方均已确定的场次。</li>
          <li>选择胜者并确认，签表自动更新晋级人选。</li>
          <li>选错时，重新打开该场更正胜者或撤销赛果。确认前会列出受影响的场次。</li>
        </ol>
      </div>
    </section>
  </aside>
}

function App() {
  const [state, setState] = useState(null)
  const [division, setDivision] = useState('men')
  const [round, setRound] = useState(0)
  const [session, setSession] = useState(null)
  const [mode, setMode] = useState(null)
  const [busy, setBusy] = useState(false)
  const [dialogError, setDialogError] = useState('')
  const [networkError, setNetworkError] = useState('')
  const [notice, setNotice] = useState('')
  const [match, setMatch] = useState(null)
  const [selection, setSelection] = useState('')
  const [change, setChange] = useState(null)
  const [dialogRevision, setDialogRevision] = useState(null)

  const accept = incoming => setState(current => !current || incoming.revision >= current.revision ? incoming : current)
  async function refresh() {
    try { accept(await request()); setNetworkError('') }
    catch (error) { setNetworkError(error.message) }
  }
  useEffect(() => {
    refresh()
    const timer = setInterval(() => { if (!document.hidden) refresh() }, hasBracketService ? 5000 : 20000)
    const onVisible = () => { if (!document.hidden) refresh() }
    document.addEventListener('visibilitychange', onVisible)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible) }
  }, [])
  useEffect(() => {
    if (!session) return
    const timer = setTimeout(() => {
      setSession(null); setMode(null); setNotice('工作人员登录已过期，请重新登录。')
    }, session.lifetime * 1000)
    return () => clearTimeout(timer)
  }, [session])

  function close() { setMode(null); setDialogError('') }
  async function action(operation) {
    setBusy(true); setDialogError('')
    try { await operation() }
    catch (error) {
      if (error.state) {
        accept(error.state)
        if (mode === 'score' || mode === 'roster' || mode === 'publish') { close(); setNotice(error.message); return }
      }
      if (error.status === 401 && mode !== 'login') {
        setSession(null); close(); setNotice(error.message); return
      }
      setDialogError(error.message)
    } finally { setBusy(false) }
  }
  function selectMatch(next) {
    setMatch({ ...next, division, revision: state.revision })
    setSelection(next.winner ?? '')
    setChange(null); setMode('score'); setNotice('')
  }
  const group = state?.groups[division]
  const hasRoster = Boolean(state?.drawnAt || Object.values(state?.groups ?? {}).some(group => group.slots.length))
  function requestRoster(body, onPreview, afterRequest) {
    action(async () => {
      try {
        const result = await request({ ...body, revision: dialogRevision }, session.token)
        if (onPreview) onPreview(result)
        else {
          accept(result); close(); setRound(0)
          setNotice(hasRoster ? '名单已更换，签表已更新。' : '名单已录入，签表已生成。')
        }
      } finally { afterRequest?.() }
    })
  }

  return <>
    <header className="site-header">
      <div className="header-inner">
        <div className="brand"><svg viewBox="0 0 28 28" width="27" height="27" aria-hidden="true"><path d="M14 8v6M5 21v-7h18v7" fill="none" stroke="currentColor" strokeWidth="2.5"/><path d="M10.5 2h7v7h-7zM2 20h7v7H2zm17 0h7v7h-7z" fill="currentColor"/></svg>单打比赛</div>
        {hasBracketService && <button className="outline" onClick={() => {
          if (session) { setSession(null); setNotice('已退出工作人员模式。') }
          else { setNotice(''); setMode('login') }
        }}>{session ? '退出工作人员模式' : '工作人员登录'}</button>}
      </div>
    </header>
    <main>
      <div className="intro">
        <h1>单打淘汰赛</h1>
        <p>查看随机抽签结果与比赛进程</p>
      </div>
      <div className="toolbar">
        <nav className="division-tabs" aria-label="比赛组别">
          {Object.entries(divisions).map(([id, name]) => <button key={id} className={division === id ? 'active' : ''} aria-pressed={division === id} onClick={() => { setDivision(id); setRound(0) }}>{name}</button>)}
        </nav>
        {session && state && <button className="outline roster-button" onClick={() => {
          setDialogRevision(state.revision); setDialogError(''); setNotice(''); setMode('roster')
        }}>{hasRoster ? '更换参赛名单' : '录入参赛名单'}</button>}
        {demo && session && state && <button className="primary roster-button" onClick={() => {
          setDialogRevision(state.revision); setDialogError(''); setNotice(''); setMode('publish')
        }}>发布公开签表</button>}
        <span className="mode-note">{demo ? '本地赛务 · ' : ''}{session ? '工作人员模式' : '公开查看'}</span>
      </div>
      {notice && <p role="status" className="notice">{notice}</p>}
      {networkError && <p role="alert" className="notice error">{networkError} <button onClick={refresh}>重试</button></p>}
      <div className="layout">
        {group ? <Bracket group={group} round={round} onRound={setRound} writable={Boolean(session)} onSelect={selectMatch} /> :
          <div className="board empty">{networkError ? '暂时无法读取签表。' : '正在读取签表…'}</div>}
        <Guide group={group} drawnAt={state?.drawnAt} />
      </div>
    </main>
    {mode === 'publish' && <Dialog title="发布公开签表" onClose={close} busy={busy}>
      <p>当前男女组的姓名、对阵和赛果将发布到公开网站。GitHub 构建完成后，访客会看到这一版。</p>
      {dialogError && <p className="error" role="alert">{dialogError}</p>}
      <div className="dialog-actions">
        <button className="outline" disabled={busy} onClick={close}>返回</button>
        <button className="primary" disabled={busy} onClick={() => action(async () => {
          await request({ action: 'publish', confirmed: true, revision: dialogRevision }, session.token)
          close(); setNotice('已提交到 GitHub，公开签表将在部署完成后更新。')
        })}>{busy ? '正在提交…' : '确认发布'}</button>
      </div>
    </Dialog>}
    {mode === 'roster' && <RosterDialog onClose={close} requestRoster={requestRoster} busy={busy} error={dialogError} replacement={hasRoster} clearError={() => setDialogError('')} />}
    {mode === 'login' && <Login busy={busy} error={dialogError} onClose={close} onSignIn={password => action(async () => {
      setSession(await request({ action: 'login', password })); close(); setNotice('已进入工作人员模式，点击对阵开始录入。')
    })} />}
    {mode === 'score' && <Dialog title={change ? '确认更新赛果' : match.winner ? '更正赛果' : '录入胜者'} onClose={close} busy={busy}>
      <p>{divisions[match.division]} · 第 {match.id} 场</p>
      {!change ? <form onSubmit={event => {
        event.preventDefault()
        action(async () => {
          const draft = { division: match.division, id: match.id, revision: match.revision, winner: selection || null }
          const preview = await request({ ...draft, action: 'preview' }, session.token)
          setChange({ ...draft, ...preview })
        })
      }}>
        <fieldset><legend>选择胜者</legend>
          {match.players.map(player => <label className="choice" key={player}><input name="winner" type="radio" value={player} checked={selection === player} onChange={() => setSelection(player)} />{player}</label>)}
          {match.winner && <label className="choice"><input name="winner" type="radio" value="" checked={!selection} onChange={() => setSelection('')} />撤销本场赛果</label>}
        </fieldset>
        <div className="dialog-actions"><button className="primary" disabled={busy || selection === (match.winner ?? '')}>核对并继续</button></div>
      </form> : <>
        <p>{change.winner ? `设为胜者 · ${change.winner}` : '撤销本场赛果'}</p>
        {change.affected.length > 0 ? <>
          <h3>受影响的场次</h3>
          <ul className="impact">{change.affected.map(item => <li key={item.id}>{item.round} · {item.byeSide === -1 ? '第 ' + item.id + ' 场' : '晋级席位 ' + item.id}（{item.players.map((player, index) => player ?? (index === item.byeSide ? '轮空' : '待定')).join(' 对 ')}）<br />{item.winner ? `将撤销已录入的胜者 ${item.winner}` : '对阵席位将更新'}</li>)}</ul>
        </> : <p>没有其他场次受影响。</p>}
        <div className="dialog-actions">
          <button className="outline" disabled={busy} onClick={() => { setChange(null); setDialogError('') }}>返回</button>
          <button className="primary" disabled={busy} onClick={() => action(async () => {
            const { affected, ...draft } = change
            accept(await request({ ...draft, action: 'save', confirmed: true }, session.token))
            close(); setNotice('赛果已更新。')
          })}>{busy ? '正在保存…' : '确认更新'}</button>
        </div>
      </>}
      {dialogError && <p className="error" role="alert">{dialogError}</p>}
    </Dialog>}
  </>
}

createRoot(document.getElementById('root')).render(<App />)
