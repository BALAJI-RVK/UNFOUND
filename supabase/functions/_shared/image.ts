import {
  ImageMagick, initializeImageMagick, MagickFormat, MagickReadSettings, ResourceLimits,
} from 'npm:@imagemagick/magick-wasm@0.0.47'

export const MAX_INPUT_BYTES = 200_000
export const MAX_DIMENSION = 1280
export const MAX_PIXELS = MAX_DIMENSION * MAX_DIMENSION
export type ImageFormat = 'image/jpeg' | 'image/webp'
export type ImageHeader = { width: number; height: number; format: ImageFormat }

function dimensions(width: number, height: number, format: ImageFormat): ImageHeader {
  if (!width || !height || width > MAX_DIMENSION || height > MAX_DIMENSION || width * height > MAX_PIXELS) {
    throw new Error('Invalid image dimensions')
  }
  return { width, height, format }
}

// Inspect bounded headers before allocating a decoded pixel buffer. The decoder
// must independently confirm the dimensions and format after this check.
export function inspectImage(bytes: Uint8Array): ImageHeader {
  if (bytes.length < 16 || bytes.length > MAX_INPUT_BYTES) throw new Error('Invalid image size')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const ascii = (offset: number, length: number) =>
    String.fromCharCode(...bytes.subarray(offset, offset + length))
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    if (bytes.at(-2) !== 0xff || bytes.at(-1) !== 0xd9) throw new Error('Invalid JPEG')
    let i = 2
    while (i + 4 <= bytes.length) {
      if (bytes[i++] !== 0xff) throw new Error('Invalid JPEG marker')
      while (bytes[i] === 0xff) i++
      const marker = bytes[i++]
      if (marker === 0xda || marker === 0xd9 || marker === 0x00) break
      if (i + 2 > bytes.length) break
      const size = view.getUint16(i)
      if (size < 2 || i + size > bytes.length) throw new Error('Invalid JPEG segment')
      if (marker === 0xc0 || marker === 0xc2) {
        if (size < 8) throw new Error('Invalid JPEG frame')
        return dimensions(view.getUint16(i + 5), view.getUint16(i + 3), 'image/jpeg')
      }
      i += size
    }
    throw new Error('Unsupported JPEG')
  }
  if (ascii(0, 4) !== 'RIFF' || ascii(8, 4) !== 'WEBP' ||
      view.getUint32(4, true) + 8 !== bytes.length) throw new Error('Unsupported image format')
  let canvas: ImageHeader | undefined
  let frame: ImageHeader | undefined
  for (let i = 12; i + 8 <= bytes.length;) {
    const tag = ascii(i, 4)
    const size = view.getUint32(i + 4, true)
    const start = i + 8
    if (start + size > bytes.length) throw new Error('Invalid WebP chunk')
    if (tag === 'ANIM' || tag === 'ANMF') throw new Error('Animated images are not allowed')
    if (tag === 'VP8X') {
      if (size < 10 || (bytes[start] & 0x02)) throw new Error('Invalid WebP canvas')
      const u24 = (p: number) => bytes[p] | bytes[p + 1] << 8 | bytes[p + 2] << 16
      canvas = dimensions(u24(start + 4) + 1, u24(start + 7) + 1, 'image/webp')
    } else if (tag === 'VP8 ') {
      if (size < 10 || ascii(start + 3, 3) !== '\x9d\x01\x2a') throw new Error('Invalid WebP frame')
      frame = dimensions(view.getUint16(start + 6, true) & 0x3fff,
        view.getUint16(start + 8, true) & 0x3fff, 'image/webp')
    } else if (tag === 'VP8L') {
      if (size < 5 || bytes[start] !== 0x2f) throw new Error('Invalid lossless WebP')
      const bits = view.getUint32(start + 1, true)
      frame = dimensions((bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1, 'image/webp')
    }
    i = start + size + (size % 2)
  }
  if (!frame || (canvas && (canvas.width !== frame.width || canvas.height !== frame.height))) {
    throw new Error('Invalid WebP dimensions')
  }
  return frame
}

let initialization: Promise<void> | undefined
async function initialize() {
  initialization ??= (async () => {
    const wasm = await Deno.readFile(new URL(import.meta.resolve('npm:@imagemagick/magick-wasm@0.0.47/magick.wasm')))
    await initializeImageMagick(wasm)
    ResourceLimits.width = BigInt(MAX_DIMENSION)
    ResourceLimits.height = BigInt(MAX_DIMENSION)
    ResourceLimits.listLength = 4n
    ResourceLimits.memory = 64n * 1024n * 1024n
    ResourceLimits.disk = 0n
    ResourceLimits.maxProfileSize = 256n * 1024n
  })()
  await initialization
}

export async function processImage(bytes: Uint8Array, limit: number) {
  const header = inspectImage(bytes)
  await initialize()
  const settings = new MagickReadSettings()
  settings.format = header.format === 'image/jpeg' ? MagickFormat.Jpeg : MagickFormat.WebP
  return ImageMagick.read(bytes, settings, image => {
    if (image.width !== header.width || image.height !== header.height) throw new Error('Image dimensions disagree')
    image.strip()
    const encode = (format: MagickFormat, quality: number) => {
      image.quality = quality
      return image.write(format, data => Uint8Array.from(data))
    }
    let output: Uint8Array
    let format: ImageFormat = 'image/webp'
    try { output = encode(MagickFormat.WebP, 76) } catch {
      format = 'image/jpeg'
      output = encode(MagickFormat.Jpeg, 72)
    }
    if (output.length > limit) throw new Error('Processed image exceeds limit')
    const verified = inspectImage(output)
    if (verified.format !== format) throw new Error('Unexpected output format')
    return { bytes: output, width: image.width, height: image.height, format }
  })
}
