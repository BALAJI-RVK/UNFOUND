import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { inspectImage, MAX_INPUT_BYTES, processImage } from '../functions/_shared/image.ts'
import { jpeg, withGps } from './image-fixture.mjs'

Deno.test('rejects invalid, oversized and excessive-dimension inputs', () => {
  assert.throws(() => inspectImage(new Uint8Array(16)))
  assert.throws(() => inspectImage(new Uint8Array(MAX_INPUT_BYTES + 1)))
  const oversized = Uint8Array.from(jpeg)
  const frame = oversized.findIndex((byte, i) => byte === 0xff && oversized[i + 1] === 0xc0)
  assert.ok(frame > 0)
  oversized[frame + 5] = 0xff
  oversized[frame + 6] = 0xff
  assert.throws(() => inspectImage(oversized))
})

Deno.test('decodes and re-encodes a GPS-tagged image without metadata', async () => {
  const input = withGps(jpeg)
  assert.ok(input.includes(Buffer.from('Exif\0\0')))
  const output = await processImage(input, 30_000)
  assert.equal(output.format, 'image/webp')
  assert.deepEqual(inspectImage(output.bytes), { width: 32, height: 32, format: 'image/webp' })
  assert.ok(output.bytes.length <= 30_000)
  const bytes = Buffer.from(output.bytes)
  assert.ok(!bytes.includes(Buffer.from('Exif\0\0')) && !bytes.includes(Buffer.from('EXIF')))
  assert.ok(!bytes.includes(Buffer.from('XMP ')))
  const second = await processImage(output.bytes, 150_000)
  assert.equal(second.width, 32)
})

Deno.test('rejects output exceeding the requested storage limit', async () => {
  await assert.rejects(() => processImage(jpeg, 1))
})
