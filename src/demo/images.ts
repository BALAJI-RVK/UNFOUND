export const imageLimits = { avatars: 30_000, 'treasure-photos': 150_000, 'discovery-proofs': 150_000 } as const
const maxInput = 40_000_000, maxPixels = 64_000_000, maxSide = 16_000

// Inspect dimensions before invoking a decoder. Only the header is read.
export function imageDimensions(bytes: Uint8Array): { width: number; height: number } {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const ascii = (at: number, length: number) => String.fromCharCode(...bytes.subarray(at, at + length))
  if (bytes.length >= 24 && ascii(0, 8) === '\x89PNG\r\n\x1a\n' && ascii(12, 4) === 'IHDR')
    return { width: v.getUint32(16), height: v.getUint32(20) }
  if (bytes.length >= 30 && ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') {
    const type = ascii(12, 4)
    if (type === 'VP8X') return { width: 1 + bytes[24] + (bytes[25] << 8) + (bytes[26] << 16),
      height: 1 + bytes[27] + (bytes[28] << 8) + (bytes[29] << 16) }
    if (type === 'VP8 ' && bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a)
      return { width: v.getUint16(26, true) & 0x3fff, height: v.getUint16(28, true) & 0x3fff }
    if (type === 'VP8L' && bytes[20] === 0x2f)
      return { width: 1 + (bytes[21] | ((bytes[22] & 0x3f) << 8)),
        height: 1 + ((bytes[22] >> 6) | (bytes[23] << 2) | ((bytes[24] & 15) << 10)) }
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let i = 2
    while (i + 3 < bytes.length) {
      if (bytes[i++] !== 0xff) break
      while (bytes[i] === 0xff) i++
      const marker = bytes[i++]
      if (marker === 0xda || marker === 0xd9) break
      if (marker === 0x01 || marker >= 0xd0 && marker <= 0xd7) continue
      if (i + 1 >= bytes.length) break
      const length = v.getUint16(i)
      if (length < 2 || i + length > bytes.length) break
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker) && length >= 8)
        return { height: v.getUint16(i + 3), width: v.getUint16(i + 5) }
      i += length
    }
  }
  throw new Error('Choose a supported JPEG, PNG or WebP photograph.')
}

type Options = { signal?: AbortSignal; progress?: (percent: number) => void }
function check(signal?: AbortSignal) { if (signal?.aborted) throw new Error('Image processing cancelled.') }
async function decode(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }) } catch { /* Try the browser image decoder. */ }
  }
  const url = URL.createObjectURL(file)
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image()
      image.onload = () => resolve(image); image.onerror = () => reject(new Error('This photograph could not be decoded.'))
      image.src = url
    })
  } finally { URL.revokeObjectURL(url) }
}
export async function compressImage(file: File, maxBytes = 150_000, { signal, progress }: Options = {}): Promise<string> {
  if (file.size > maxInput) throw new Error('Choose a photograph smaller than 40 MB.')
  check(signal); progress?.(5)
  const dimensions = imageDimensions(new Uint8Array(await file.slice(0, 1_000_000).arrayBuffer()))
  if (!dimensions.width || !dimensions.height || Math.max(dimensions.width, dimensions.height) > maxSide ||
    dimensions.width * dimensions.height > maxPixels) throw new Error('This photograph is too large to decode safely. Choose a smaller copy.')
  check(signal); progress?.(15)
  const image = await decode(file)
  try {
    check(signal)
    const width = image instanceof HTMLImageElement ? image.naturalWidth : image.width
    const height = image instanceof HTMLImageElement ? image.naturalHeight : image.height
    if (!width || !height || width * height > maxPixels) throw new Error('This photograph is too large to decode safely.')
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Image processing is unavailable in this browser.')
    let scale = Math.min(1, 1280 / Math.max(width, height))
    for (let step = 0; step < 8; step++, scale *= .75) {
      check(signal)
      canvas.width = Math.max(1, Math.round(width * scale)); canvas.height = Math.max(1, Math.round(height * scale))
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
      for (const quality of [.85, .72, .58, .44, .3]) {
        check(signal)
        const encode = (type: string) => new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, quality))
        let blob = await encode('image/webp')
        if (!blob || blob.type !== 'image/webp') blob = await encode('image/jpeg')
        progress?.(20 + Math.min(75, step * 9 + Math.round((.85 - quality) * 12)))
        if (blob && ['image/webp', 'image/jpeg'].includes(blob.type) && blob.size <= maxBytes) {
          check(signal)
          const result = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader()
            reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error('Could not read the preview.'))
            reader.readAsDataURL(blob!)
          })
          check(signal); progress?.(100); return result
        }
      }
    }
    throw new Error(`Could not fit this photograph within ${Math.round(maxBytes / 1000)} KB. Try a simpler image.`)
  } finally { if ('close' in image) image.close() }
}

// Decode the locally produced preview without a fetch, which CSP may disallow.
export function dataUrlBlob(value: string): Blob {
  const match = /^data:(image\/(?:webp|jpeg));base64,([A-Za-z0-9+/]+={0,2})$/i.exec(value)
  if (!match) throw new Error('Choose a processed photograph first.')
  const binary = atob(match[2]), bytes = Uint8Array.from(binary, c => c.charCodeAt(0))
  return new Blob([bytes], { type: match[1] })
}
