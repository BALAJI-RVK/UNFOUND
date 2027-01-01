export async function compressImage(file: File, maxBytes = 150_000): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Choose a JPEG, PNG or WebP image.')
  if (file.size > 15_000_000) throw new Error('Choose an image smaller than 15 MB.')
  const bitmap = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas')
    let scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height))
    for (let attempt = 0; attempt < 8; attempt++) {
      canvas.width = Math.max(1, Math.round(bitmap.width * scale))
      canvas.height = Math.max(1, Math.round(bitmap.height * scale))
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Image processing is unavailable in this browser.')
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      for (const quality of [.85, .7, .55, .4]) {
        const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', quality))
        if (blob && blob.type === 'image/webp' && blob.size <= maxBytes) {
          return await new Promise<string>((resolve, reject) => {
            const reader = new FileReader()
            reader.onload = () => resolve(String(reader.result))
            reader.onerror = () => reject(new Error('Could not read image.'))
            reader.readAsDataURL(blob)
          })
        }
      }
      scale *= .75
    }
    throw new Error(`Could not compress this image below ${Math.round(maxBytes / 1000)} KB.`)
  } finally { bitmap.close() }
}
