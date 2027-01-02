type Result = { status: number; id?: string }
const transient = (status: number) => [0, 408, 500, 502, 503, 504, 546].includes(status)
export async function retryUpload(send: () => Promise<Result>, wait: (attempt: number) => Promise<void>,
  notify: (attempt: number) => void): Promise<string> {
  for (let attempt = 0; attempt < 3; attempt++) {
    notify(attempt)
    const result = await send()
    if (result.status >= 200 && result.status < 300 && result.id) return result.id
    if (!transient(result.status) || attempt === 2) {
      throw new Error(result.status === 429 ? 'Upload limit reached. Try again later.' :
        transient(result.status) ? 'Upload interrupted. Check your connection and retry.' :
          'Image upload failed. Check the image and retry.')
    }
    await wait(attempt)
  }
  throw new Error('Image upload failed.')
}
