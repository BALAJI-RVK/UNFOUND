import test from 'node:test'
import assert from 'node:assert/strict'
import { retryUpload } from '../src/services/live/upload-retry.ts'

test('transient image failures retry at most twice', async () => {
  const responses = [{ status: 503 }, { status: 0 }, { status: 200, id: 'same-image' }]
  const waits = [], attempts = []
  assert.equal(await retryUpload(async () => responses.shift(), async n => waits.push(n), n => attempts.push(n)), 'same-image')
  assert.deepEqual(waits, [0, 1]); assert.deepEqual(attempts, [0, 1, 2])
})
test('permanent errors, retry exhaustion and cancellation fail closed', async () => {
  let calls = 0
  await assert.rejects(retryUpload(async () => { calls++; return { status: 400 } }, async () => {}, () => {}))
  assert.equal(calls, 1); calls = 0
  await assert.rejects(retryUpload(async () => { calls++; return { status: 503 } }, async () => {}, () => {}))
  assert.equal(calls, 3)
  await assert.rejects(retryUpload(async () => ({ status: 503 }), async () => { throw new Error('Upload cancelled.') }, () => {}),
    /cancelled/)
})
