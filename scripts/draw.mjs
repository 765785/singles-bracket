import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

import { draw, parseRoster } from '../supabase/functions/_shared/roster.mjs'
export { draw, parseRoster }

if (process.argv[1] && fileURLToPath(import.meta.url).toLowerCase() === process.argv[1].toLowerCase()) {
  const input = process.argv[2]
  if (!input) throw new Error('用法 npm run draw -- <TSV 名单路径>')
  const roster = parseRoster(await readFile(input, 'utf8'))
  const drawnAt = new Date().toISOString()
  const groups = Object.fromEntries(Object.entries(roster).map(([division, names]) => [division, { slots: draw(names), results: {} }]))
  await mkdir('draw-private', { recursive: true })
  const path = 'draw-private/' + drawnAt.replace(/[:.]/g, '-') + '.json'
  await writeFile(path, JSON.stringify({ groups, drawnAt }, null, 2), { flag: 'wx' })
  const sqlValue = value => "'" + value.replaceAll("'", "''") + "'"
  const publish = `UPDATE public.singles_bracket SET groups = ${sqlValue(JSON.stringify(groups))}::jsonb, "drawnAt" = ${sqlValue(drawnAt)}::timestamptz, revision = revision + 1 WHERE id = 1 AND "drawnAt" IS NULL RETURNING revision, "drawnAt";\n`
  await writeFile(path.replace(/\.json$/, '.sql'), publish, { flag: 'wx' })
  console.log(`男子 ${roster.men.length} 人，女子 ${roster.women.length} 人。待确认签表已写入 ${path}。`)
}
