import React, { useEffect, useRef } from 'react'

export function Dialog({ title, children, onClose, busy }) {
  const dialog = useRef(null)
  useEffect(() => { dialog.current.showModal() }, [])
  return (
    <dialog ref={dialog} onCancel={event => { event.preventDefault(); if (!busy) onClose() }} aria-labelledby="dialog-title">
      <div className="dialog-top"><h2 id="dialog-title">{title}</h2><button type="button" disabled={busy} className="close" aria-label="关闭" onClick={onClose}>×</button></div>
      {children}
    </dialog>
  )
}

export function Login({ onClose, onSignIn, busy, error }) {
  return (
    <Dialog title="工作人员登录" onClose={onClose} busy={busy}>
      <p>输入工作人员共享密码。有修改权限的人员可录入、更正或撤销胜者。</p>
      <form onSubmit={event => {
        event.preventDefault()
        onSignIn(new FormData(event.currentTarget).get('password'))
      }}>
        <label htmlFor="password">工作人员密码</label>
        <input id="password" name="password" type="password" autoComplete="current-password" maxLength={512} required autoFocus />
        {error && <p role="alert" className="error">{error}</p>}
        <div className="dialog-actions"><button className="primary" disabled={busy}>{busy ? '正在验证…' : '登录'}</button></div>
      </form>
    </Dialog>
  )
}
