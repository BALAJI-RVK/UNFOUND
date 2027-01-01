// Generate a deterministic, fictional 1024px photo-like JPEG for runtime tests.
import { ImageMagick, initializeImageMagick, MagickFormat } from 'npm:@imagemagick/magick-wasm@0.0.47'

const path = Deno.args[0]
if (!path) throw new Error('Provide an output path outside the repository')
await initializeImageMagick(await Deno.readFile(new URL(import.meta.resolve('npm:@imagemagick/magick-wasm@0.0.47/magick.wasm'))))
const size = 1024
const header = new TextEncoder().encode('P6\n' + size + ' ' + size + '\n255\n')
const pixels = new Uint8Array(header.length + size * size * 3)
pixels.set(header)
let seed = 42
for (let y = 0; y < size; y++) {
  for (let x = 0; x < size; x++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const noise = (seed >>> 28) - 8
    const index = header.length + (y * size + x) * 3
    pixels[index] = Math.max(0, Math.min(255, (x >> 2) + noise))
    pixels[index + 1] = Math.max(0, Math.min(255, (y >> 2) + noise))
    pixels[index + 2] = Math.max(0, Math.min(255, ((x + y) >> 3) + noise))
  }
}
const jpeg = ImageMagick.read(pixels, image => {
  image.quality = 55
  return image.write(MagickFormat.Jpeg, bytes => Uint8Array.from(bytes))
})
if (jpeg.length > 200_000) throw new Error('Stress fixture exceeds input limit')
await Deno.writeFile(path, jpeg)
console.log('Generated synthetic image, bytes ' + jpeg.length)
