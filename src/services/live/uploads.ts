import type { Session } from '@supabase/supabase-js'
import type { ImageKind } from '../backend'

// XHR supplies upload progress. The server still validates and re-encodes every image.
export function uploadWithProgress(kind: ImageKind, blob: Blob, session: Session,
  onProgress: (percent: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest()
    const url = new URL('/functions/v1/image-service/upload', import.meta.env.VITE_SUPABASE_URL)
    request.open('POST', url)
    request.timeout = 60_000
    request.setRequestHeader('apikey', import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)
    request.setRequestHeader('Authorization', `Bearer ${session.access_token}`)
    request.setRequestHeader('Content-Type', 'application/octet-stream')
    request.setRequestHeader('x-image-kind', kind)
    request.upload.onprogress = event => {
      if (event.lengthComputable) onProgress(Math.round(event.loaded / event.total * 100))
    }
    request.onerror = () => reject(new Error('Upload interrupted. Check your connection and retry.'))
    request.onabort = request.onerror
    request.ontimeout = request.onerror
    request.onload = () => {
      try {
        const data = JSON.parse(request.responseText) as { id?: string }
        if (request.status < 200 || request.status >= 300 || !data.id) throw new Error()
        resolve(data.id)
      } catch { reject(new Error(request.status === 429 ? 'Upload limit reached. Try again later.' : 'Image upload failed. Check the image and retry.')) }
    }
    request.send(blob)
  })
}

export async function imageBlob(dataUrl: string): Promise<Blob> {
  if (!/^data:image\/(webp|jpeg|png);base64,/i.test(dataUrl)) throw new Error('Choose an image first.')
  return (await fetch(dataUrl)).blob()
}
