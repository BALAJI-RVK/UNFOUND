// Operator-only. Sending an invitation is an external email action.
import { createClient } from '@supabase/supabase-js'

const url = 'https://zlscqmpfmkfrfjwqifsb.supabase.co'
const secret = process.env.SUPABASE_SECRET_KEY
const email = process.env.UNFOUND_INVITE_EMAIL
if (!process.argv.includes('--send') || !secret?.startsWith('sb_secret_') ||
    !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error('Provide SUPABASE_SECRET_KEY and UNFOUND_INVITE_EMAIL, then run with --send.')
  process.exit(1)
}
const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } })
const { error } = await admin.auth.admin.inviteUserByEmail(email, {
  redirectTo: 'http://localhost:5173/auth/callback',
})
if (error) {
  console.error('Invitation failed. Check Auth configuration and email delivery limits.')
  process.exitCode = 1
} else {
  console.log('Invitation requested. Campus verification remains pending.')
}
