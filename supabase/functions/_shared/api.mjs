import { planScore } from './bracket.mjs'
import { draw, rosterPlan } from './roster.mjs'

export function createApi({ read, update, signIn, isStaff, verifyRosterCodes, origin, publish }) {
  return async request => {
    const headers = {
      'Access-Control-Allow-Origin': origin || '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'authorization, content-type',
      'Cache-Control': 'no-store',
      'Content-Type': 'application/json; charset=utf-8',
    }
    const reply = (data, status = 200) => new Response(JSON.stringify(data), { status, headers })
    try {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
      if (request.method === 'GET') return reply(await read())
      if (request.method !== 'POST') return reply({ error: '操作不受支持。' }, 405)
      let body
      try { body = await request.json() } catch { return reply({ error: '请求格式有误。' }, 400) }
      if (!body || typeof body !== 'object') return reply({ error: '请求格式有误。' }, 400)
      if (body.action === 'login') {
        if (typeof body.password !== 'string' || !body.password || body.password.length > 512) {
          return reply({ error: '请输入工作人员密码。' }, 400)
        }
        const session = await signIn(body.password)
        if (session?.limited) return reply({ error: '登录尝试过多，请稍后再试。' }, 429)
        if (!session) return reply({ error: '密码有误，请重新输入。' }, 401)
        return reply(session)
      }
      const token = request.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1]
      if (!token || !await isStaff(token)) return reply({ error: '请先登录工作人员模式。' }, 401)
      const state = await read()
      if (body.revision !== state.revision) return reply({ error: '签表已更新，请核对最新内容后重试。', state }, 409)
      if (body.action === 'publish' && publish) {
        if (!body.confirmed) return reply({ error: '请确认公开发布。' }, 422)
        try {
          if (!await publish(state)) return reply({ error: '上一版签表正在上传，请稍后重试。' }, 409)
          return reply({ revision: state.revision })
        } catch {
          return reply({ error: '上传 GitHub 失败，本地签表已保存。请检查本机 GitHub 登录和网络后重试。' }, 503)
        }
      }
      if (body.action === 'previewRoster' || body.action === 'saveRoster') {
        let plan
        try { plan = rosterPlan(state, body.roster) }
        catch (error) { return reply({ error: error.message }, 422) }
        if (body.action === 'previewRoster') return reply(plan)
        if (body.confirmed !== true) return reply({ error: '请确认名单及抽签影响。' }, 422)
        if (plan.replacement) {
          const verdict = await verifyRosterCodes(body.staffCode, body.rosterCode)
          if (verdict?.limited) return reply({ error: '验证尝试过多，请稍后重试。' }, 429)
          if (verdict !== true) return reply({ error: '双密码验证失败，请重新输入。' }, 403)
        }
        const groups = { ...state.groups }
        for (const { division } of plan.changes) groups[division] = { slots: draw(plan.names[division]), results: {} }
        const updated = await update(state.revision, groups, new Date().toISOString())
        if (!updated) return reply({ error: '签表已更新，请重新核对名单。', state: await read() }, 409)
        return reply(updated)
      }
      if (body.action !== 'preview' && body.action !== 'save') return reply({ error: '操作不受支持。' }, 400)
      let plan
      try { plan = planScore(state, body.division, body.id, body.winner) }
      catch (error) { return reply({ error: error.message }, 422) }
      if (body.action === 'preview') return reply({ affected: plan.affected })
      if (body.confirmed !== true) return reply({ error: '请确认本次修改。' }, 422)
      const updated = await update(state.revision, plan.groups)
      if (!updated) return reply({ error: '赛果已更新，请核对最新签表后重试。', state: await read() }, 409)
      return reply(updated)
    } catch {
      return reply({ error: '服务暂时无法完成请求，请稍后重试。' }, 503)
    }
  }
}
