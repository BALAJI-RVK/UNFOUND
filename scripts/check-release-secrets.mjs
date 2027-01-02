/* global process, console, Buffer */
import { execFileSync } from 'node:child_process'
import { readFile, readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'

const tracked = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { encoding: 'utf8' })
  .split('\0').filter(Boolean)
async function walk(path) {
  const entries = await readdir(path, { withFileTypes: true })
  return (await Promise.all(entries.map(e => e.isDirectory() ? walk(join(path, e.name)) : join(path, e.name)))).flat()
}
const built = (await Promise.all(['dist', '.cache/release-check'].map(path =>
  stat(path).then(() => walk(path)).catch(() => [])))).flat()
const patterns = [
  /sb_secret_[A-Za-z0-9_-]{20,}/,
  /gh[pousr]_[A-Za-z0-9]{25,}/,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /postgres(?:ql)?:\/\/[^\s:/]+:[^\s@]+@/i,
]
function hasSecret(text) {
  let found = patterns.some(pattern => pattern.test(text))
  for (const match of text.matchAll(/eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}/g)) {
    try {
      const payload = JSON.parse(Buffer.from(match[0].split('.')[1], 'base64url').toString())
      if (payload.role === 'service_role' || payload.role === 'supabase_admin') found = true
    } catch { /* Not a JWT payload. */ }
  }
  return found
}
const hits = []
for (const file of [...tracked, ...built]) {
  const bytes = await readFile(file).catch(() => null)
  if (!bytes || bytes.includes(0)) continue
  if (hasSecret(bytes.toString('utf8'))) hits.push(file)
}
if (process.argv.includes('--history')) {
  const history = execFileSync('git', ['log', '--all', '--format=@@UNFOUND_COMMIT_%H', '--patch', '--no-ext-diff', '--no-renames'],
    { encoding: 'utf8', maxBuffer: 128 * 1024 * 1024 })
  for (const part of history.split(/^@@UNFOUND_COMMIT_/m).filter(Boolean)) {
    if (hasSecret(part)) hits.push('commit ' + part.slice(0, 40))
  }
}
if (hits.length) { console.error('Potential credentials in files:', hits.join(', ')); process.exitCode = 1 }
else console.log(`No privileged credential patterns found in ${tracked.length} repository paths and ${built.length} build files.`)
