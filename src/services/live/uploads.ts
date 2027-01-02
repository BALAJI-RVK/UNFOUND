import { useEffect, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { ImageKind } from '../backend'
import { retryUpload } from './upload-retry'
import { dataUrlBlob, imageLimits } from '../../demo/images'

const cancelled = () => new Error('Upload cancelled.')

function send(kind: ImageKind, blob: Blob, session: Session, id: string, signal: AbortSignal,
  onProgress: (percent: number) => void): Promise<{ status: number; id?: string }> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(cancelled()); return }
    const request = new XMLHttpRequest()
    const url = new URL('/functions/v1/image-service/upload', import.meta.env.VITE_SUPABASE_URL)
    const abort = () => request.abort()
    const finish = () => signal.removeEventListener('abort', abort)
    request.open('POST', url); request.timeout = 60_000
    request.setRequestHeader('apikey', import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)
    request.setRequestHeader('Authorization', 'Bearer ' + session.access_token)
    request.setRequestHeader('Content-Type', 'application/octet-stream')
    request.setRequestHeader('x-image-kind', kind); request.setRequestHeader('x-image-request', id)
    request.upload.onprogress = e => { if (e.lengthComputable) onProgress(Math.round(e.loaded / e.total * 100)) }
    request.onerror = request.ontimeout = () => { finish(); resolve({ status: 0 }) }
    request.onabort = () => { finish(); reject(cancelled()) }
    request.onload = () => {
      finish()
      let result: { id?: string } = {}
      try { result = JSON.parse(request.responseText) } catch { /* Invalid responses fail closed. */ }
      resolve({ status: request.status, id: result.id })
    }
    signal.addEventListener('abort', abort, { once: true })
    request.send(blob)
  })
}
function delay(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) { reject(cancelled()); return }
    const abort = () => { clearTimeout(timer); reject(cancelled()) }
    const timer = setTimeout(() => { signal.removeEventListener('abort', abort); resolve() }, ms)
    signal.addEventListener('abort', abort, { once: true })
  })
}
export function useImageUpload() {
  const active = useRef<AbortController | null>(null)
  const request = useRef<{ key: string; id: string } | null>(null)
  const [retryMessage, setRetryMessage] = useState('')
  const [uploading, setUploading] = useState(false)
  useEffect(() => () => { active.current?.abort() }, [])
  async function upload(kind: ImageKind, dataUrl: string, session: Session, progress: (p: number) => void) {
    if (active.current) throw new Error('An upload is already in progress.')
    const key = kind + ':' + dataUrl
    if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() }
    const controller = new AbortController(); active.current = controller
    setUploading(true)
    try {
      const blob = await imageBlob(dataUrl)
      if (blob.size > imageLimits[kind]) throw new Error('The processed photograph exceeds the upload limit.')
      return await retryUpload(
        () => send(kind, blob, session, request.current!.id, controller.signal, progress),
        attempt => delay(400 * 2 ** attempt + Math.random() * 400 * 2 ** attempt, controller.signal),
        attempt => { progress(0); setRetryMessage(attempt ? 'Retrying upload · attempt ' + (attempt + 1) + ' of 3' : '') },
      )
    } finally { active.current = null; setRetryMessage(''); setUploading(false) }
  }
  return { upload, cancel: () => active.current?.abort(), retryMessage, uploading }
}
export async function imageBlob(dataUrl: string): Promise<Blob> {
  return dataUrlBlob(dataUrl)
}
