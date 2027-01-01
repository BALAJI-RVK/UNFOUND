import { Buffer } from 'node:buffer'
import { readFileSync } from 'node:fs'

// Synthetic 32 × 32 solid JPEG, generated for the test.
export const jpeg = Buffer.from(readFileSync(new URL('./synthetic-jpeg.b64', import.meta.url), 'utf8').trim(), 'base64')

export function withGps(input) {
  const tiff = Buffer.alloc(70)
  tiff.write('II', 0); tiff.writeUInt16LE(42, 2); tiff.writeUInt32LE(8, 4)
  tiff.writeUInt16LE(1, 8); tiff.writeUInt16LE(0x8825, 10); tiff.writeUInt16LE(4, 12)
  tiff.writeUInt32LE(1, 14); tiff.writeUInt32LE(26, 18)
  tiff.writeUInt16LE(1, 26); tiff.writeUInt16LE(2, 28); tiff.writeUInt16LE(5, 30)
  tiff.writeUInt32LE(3, 32); tiff.writeUInt32LE(44, 36)
  for (let i = 0; i < 3; i++) { tiff.writeUInt32LE(i + 1, 44 + i * 8); tiff.writeUInt32LE(1, 48 + i * 8) }
  const exif = Buffer.concat([Buffer.from('Exif\0\0'), tiff])
  const marker = Buffer.alloc(4); marker[0] = 0xff; marker[1] = 0xe1; marker.writeUInt16BE(exif.length + 2, 2)
  return Buffer.concat([input.subarray(0, 2), marker, exif, input.subarray(2)])
}
