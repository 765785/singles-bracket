import { execFile } from 'node:child_process'

const repository = 'repos/765785/singles-bracket/contents/public/bracket.json'

function github(args, input) {
  return new Promise((resolve, reject) => {
    const child = execFile('gh', ['api', ...args], { timeout: 25000, windowsHide: true }, (error, stdout) => {
      if (error) { reject(error); return }
      try { resolve(JSON.parse(stdout)) } catch (invalid) { reject(invalid) }
    })
    child.stdin.on('error', () => {})
    child.stdin.end(input)
  })
}

export async function publishBracket({ revision, drawnAt, groups }) {
  const snapshot = Buffer.from(JSON.stringify({ revision, drawnAt, groups }) + '\n').toString('base64')
  const current = await github([repository + '?ref=main'])
  if (snapshot === current.content.replace(/\s/g, '')) return
  await github(['--method', 'PUT', repository, '--input', '-'], JSON.stringify({
    message: 'Publish tournament bracket revision ' + revision,
    content: snapshot,
    sha: current.sha,
    branch: 'main',
  }))
}
