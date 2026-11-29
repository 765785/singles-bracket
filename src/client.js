const endpoint = import.meta.env.VITE_BRACKET_API || (import.meta.env.DEV ? './demo-api' : '')

export const hasBracketService = Boolean(endpoint)

export async function request(body, token) {
  if (!endpoint && body) throw new Error('请在本机操作比赛。')
  let response
  try {
    response = await fetch(endpoint || './bracket.json', {
      method: body ? 'POST' : 'GET',
      headers: { ...(body && { 'Content-Type': 'application/json' }), ...(token && { Authorization: 'Bearer ' + token }) },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    })
  } catch { throw new Error('连接失败，请检查网络后重试。') }
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw Object.assign(new Error(data.error || '服务暂时不可用。'), { status: response.status, state: data.state })
  return data
}
