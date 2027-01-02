/* global process, console */
// Trusted operator command. No action is taken without --execute.
import { createClient } from '@supabase/supabase-js'
import { spawn } from 'node:child_process'
import { once } from 'node:events'

const url = 'https://zlscqmpfmkfrfjwqifsb.supabase.co'
if (!process.argv.includes('--execute')) {
  console.log('Maintenance would prune expired sessions, access requests, abandoned invitations and orphan images.')
  console.log('Run with --execute in a trusted environment after reviewing retention rules.')
  process.exit(0)
}
const secret = process.env.SUPABASE_SECRET_KEY
if (!secret?.startsWith('sb_secret_')) throw new Error('A server-side Supabase secret is required.')
const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } })
for (const fn of ['prune_guest_access', 'prune_onboarding', 'prune_manual_invitations', 'prune_zone_previews']) {
  const { error } = await admin.rpc(fn)
  if (error) throw new Error('Maintenance failed at ' + fn)
  console.log(fn + ' completed.')
}
const child = spawn(process.execPath, ['scripts/cleanup-images.mjs', '--execute'], { stdio: 'inherit', env: process.env })
const [code] = await once(child, 'exit')
if (code !== 0) process.exitCode = 1
