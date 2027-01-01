// Operator-only maintenance. Run periodically from a trusted environment.
import { createClient } from '@supabase/supabase-js'

const url = 'https://zlscqmpfmkfrfjwqifsb.supabase.co'
const secret = process.env.SUPABASE_SECRET_KEY
if (!process.argv.includes('--execute') || !secret?.startsWith('sb_secret_')) {
  console.error('Provide SUPABASE_SECRET_KEY and run with --execute.')
  process.exit(1)
}
const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } })
const buckets = new Set(['treasure-photos', 'discovery-proofs', 'avatars'])
const keyPattern = /^[0-9a-f-]{36}\/[0-9a-f-]{36}$/i
let removed = 0
try {
  for (let batch = 0; batch < 20; batch++) {
    const { data, error } = await admin.rpc('image_cleanup_candidates')
    if (error) throw new Error('Candidate lookup failed')
    if (!data?.length) break
    for (const item of data) {
      if (!buckets.has(item.bucket) || !keyPattern.test(item.key)) throw new Error('Invalid cleanup record')
      const deletion = await admin.storage.from(item.bucket).remove([item.key])
      if (deletion.error) throw new Error('Storage deletion failed')
      const finish = await admin.rpc('finish_image_cleanup', { p_id: item.id })
      if (finish.error) throw new Error('Cleanup completion failed')
      removed++
    }
  }
  console.log('Image cleanup completed. Records removed: ' + removed)
} catch {
  console.error('Image cleanup failed. Durable cleanup records can be retried.')
  process.exitCode = 1
}
