// Read-only denial checks against the approved development gateway.
import assert from 'node:assert/strict'
const base = 'https://zlscqmpfmkfrfjwqifsb.supabase.co/functions/v1/access-gateway'
const origin = 'https://unfound-beta.pages.dev'
async function post(action, body, headers = {}) {
  return fetch(base + '/' + action, { method: 'POST', headers: {
    'content-type': 'application/json', origin, ...headers,
  }, body: JSON.stringify(body) })
}
const allowed = await post('history', {})
assert.equal(allowed.status, 403)
assert.equal(allowed.headers.get('access-control-allow-origin'), origin)
const blocked = await post('history', {}, { origin: 'https://untrusted.example.invalid' })
assert.equal(blocked.status, 403)
assert.notEqual(blocked.headers.get('access-control-allow-origin'), '*')
assert.equal((await post('history', {}, { 'x-unfound-guest': '0'.repeat(64) })).status, 403)
assert.equal((await post('issue-lab', { email: 'unused@example.invalid' })).status, 401)
assert.equal((await post('redeem', { token: 'invalid', password: 'invalid' })).status, 400)
console.log('Gateway origin and unauthorized-operation checks passed.')
