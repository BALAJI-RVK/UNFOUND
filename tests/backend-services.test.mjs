import test from 'node:test'
import assert from 'node:assert/strict'
import { createBackendServices } from '../src/services/backend/index.ts'

test('publication reveals the code only to the calling creator', async () => {
  const calls = []
  const services = createBackendServices({
    rpc: async (name, args) => {
      calls.push({ name, args })
      return { data: { id: 'treasure', discovery_code: 'fictional-code' }, error: null }
    },
  })
  const result = await services.treasures.publishOnce('campus', 'request', { title: 'Letter' })
  assert.deepEqual(result, { id: 'treasure', discoveryCode: 'fictional-code' })
  assert.equal(calls[0].name, 'publish_treasure_once')
  assert.equal(calls[0].args.p_campus, 'campus')
})

test('claims preserve server denial and reject malformed responses', async () => {
  let data = { ok: false, error: 'Try again later' }
  const services = createBackendServices({ rpc: async () => ({ data, error: null }) })
  assert.deepEqual(await services.discovery.claim('id', 'code'), data)
  data = { ok: true, claim_id: 'id', status: 'confirmed' }
  assert.deepEqual(await services.discovery.claim('id', 'code'), data)
  data = { ok: true }
  await assert.rejects(() => services.discovery.claim('id', 'code'), /Unexpected claim response/)
})

test('retry-safe publication sends the same request identifier to the server', async () => {
  const calls = []
  const services = createBackendServices({ rpc: async (name, args) => {
    calls.push({ name, args })
    return { data: { id: 'treasure', discovery_code: 'fictional-code' }, error: null }
  } })
  await services.treasures.publishOnce('campus', 'request', { title: 'Letter' })
  await services.treasures.publishOnce('campus', 'request', { title: 'Letter' })
  assert.equal(calls[0].name, 'publish_treasure_once')
  assert.equal(calls[0].args.p_request, calls[1].args.p_request)
})

test('auth callbacks reject foreign origins and recovery uses a fixed path', async () => {
  let redirect
  const services = createBackendServices({
    auth: { resetPasswordForEmail: async (_email, options) => {
      redirect = options.redirectTo
      return { data: {}, error: null }
    } },
  })
  await services.auth.recover('fictional@example.invalid', 'http://localhost:5173')
  assert.equal(redirect, 'http://localhost:5173/auth/callback')
  await assert.rejects(() => services.auth.completeCallback(new URL('https://evil.example/auth/callback?code=x'), 'http://localhost:5173'))
  assert.throws(() => services.auth.recover('fictional@example.invalid', 'http://example.com'))
})

test('RPC errors are surfaced and private image operations use the trusted handler', async () => {
  const calls = []
  const services = createBackendServices({
    rpc: async () => ({ data: null, error: { message: 'Not authorized' } }),
    functions: { invoke: async (name, options) => {
      calls.push({ name, options })
      return { data: { id: 'asset' }, error: null }
    } },
  })
  await assert.rejects(() => services.treasures.list('campus'), /Not authorized/)
  await services.images.upload('avatars', new Blob(['fictional']))
  await services.images.access('asset')
  assert.equal(calls[0].name, 'image-service/upload')
  assert.equal(calls[0].options.headers['x-image-kind'], 'avatars')
  assert.equal(calls[1].name, 'image-service/access')
})
