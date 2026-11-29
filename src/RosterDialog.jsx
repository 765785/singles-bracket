import React, { useState } from 'react'
import { divisions } from '../supabase/functions/_shared/bracket.mjs'
import { parseRoster } from '../supabase/functions/_shared/roster.mjs'
import { Dialog } from './Dialogs.jsx'

export function RosterDialog({ onClose, requestRoster, busy, error, replacement, clearError }) {
  const [raw, setRaw] = useState('')
  const [draft, setDraft] = useState(null)
  const [inputError, setInputError] = useState('')
  return (
    <Dialog title={replacement ? '更换参赛名单' : '录入参赛名单'} onClose={onClose} busy={busy}>
      {!draft ? <form onSubmit={event => {
        event.preventDefault()
        setInputError('')
        let names
        try { names = parseRoster(raw) }
        catch (problem) { setInputError(problem.message); return }
        const roster = ['姓名\t性别', ...names.men.map(name => name + '\t男'), ...names.women.map(name => name + '\t女')].join('\n')
        requestRoster({ action: 'previewRoster', roster }, preview => setDraft({ ...preview, roster }))
      }}>
        <p>可粘贴腾讯表格或 Markdown 表格。保留「姓名」和「性别」表头，电话及其他列会在发送前丢弃。</p>
        {replacement && <p>请粘贴两组的完整名单。名单有变化的组会重新抽签，该组原赛果会被清除。</p>}
        <label htmlFor="roster-text">粘贴参赛名单</label>
        <textarea id="roster-text" value={raw} maxLength={128000} onChange={event => setRaw(event.target.value)} rows={6} required spellCheck={false} />
        {inputError && <p role="alert" className="error">{inputError}</p>}
        <div className="dialog-actions"><button className="primary" disabled={busy}>{busy ? '正在核对…' : '预览名单'}</button></div>
      </form> : <form onSubmit={event => {
        event.preventDefault()
        const form = event.currentTarget
        const values = new FormData(form)
        requestRoster({
          action: 'saveRoster', roster: draft.roster, confirmed: true,
          ...(draft.replacement && { staffCode: values.get('staffCode'), rosterCode: values.get('rosterCode') }),
        }, undefined, () => {
          if (draft.replacement) form.querySelectorAll('input[type=password]').forEach(input => { input.value = '' })
        })
      }}>
        <div className="roster-preview">
          {Object.entries(draft.names).map(([division, names]) => (
            <section key={division}><h3>{divisions[division]} · {names.length} 人</h3><p>{names.join('、') || '暂无选手'}</p></section>
          ))}
        </div>
        <p>确认后将保存名单并生成签表。本地赛务可再点击「发布公开签表」供访客查看。</p>
        {draft.replacement && <>
          <h3>本次更换的影响</h3>
          <ul className="impact">{draft.changes.map(({ division, recorded }) => (
            <li key={division}>{divisions[division]}重新抽签{recorded ? `，清除 ${recorded} 场已录赛果` : '，目前没有已录赛果'}。</li>
          ))}</ul>
          <div className="roster-codes">
            <label htmlFor="staff-code">第一道密码（工作人员密码）</label>
            <input id="staff-code" type="password" name="staffCode" autoComplete="off" maxLength={512} required />
            <label htmlFor="roster-code">第二道密码（名单修改密码）</label>
            <input id="roster-code" type="password" name="rosterCode" autoComplete="off" maxLength={512} required />
          </div>
        </>}
        <div className="dialog-actions">
          <button type="button" className="outline" disabled={busy} onClick={() => { clearError(); setDraft(null) }}>返回修改</button>
          <button className="primary" disabled={busy}>{busy ? '正在保存…' : draft.replacement ? '确认更换并抽签' : '确认录入并抽签'}</button>
        </div>
      </form>}
      {error && <p role="alert" className="error">{error}</p>}
    </Dialog>
  )
}
