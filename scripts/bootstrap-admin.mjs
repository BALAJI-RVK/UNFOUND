// Trusted operator only. No password is created or printed.
import { createClient } from '@supabase/supabase-js'
import { execFile, spawn } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, readFile, writeFile, unlink, rmdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const ref = 'zlscqmpfmkfrfjwqifsb'
const campus = '10000000-0000-4000-8000-000000000002'
const secret = process.env.SUPABASE_SECRET_KEY
const email = process.env.UNFOUND_BOOTSTRAP_EMAIL?.trim().toLowerCase()
if (!process.argv.includes('--apply') || !secret?.startsWith('sb_secret_') || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error('Provide the server secret and bootstrap email through the environment, then use --apply.')
  process.exit(1)
}
const linked = (await readFile('supabase/.temp/project-ref', 'utf8')).trim()
if (linked !== ref) throw new Error('Linked project does not match the approved target.')
const admin = createClient(`https://${ref}.supabase.co`, secret, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
})
async function findUser() {
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 })
    if (error) throw new Error('Account lookup failed.')
    const user = data.users.find(u => u.email?.toLowerCase() === email)
    if (user) return user
    if (data.users.length < 1000) return null
  }
}
async function copyLink(link) {
  if (process.platform !== 'win32') throw new Error('Clipboard fallback requires Windows.')
  await new Promise((resolveCopy, reject) => {
    const child = spawn('clip.exe', [], { stdio: ['pipe', 'ignore', 'ignore'], windowsHide: true })
    child.on('error', reject)
    child.on('exit', code => code === 0 ? resolveCopy() : reject(new Error('Clipboard unavailable.')))
    child.stdin.end(link)
  })
}
let user = await findUser()
let activation = user?.email_confirmed_at ? 'already confirmed' : ''
if (user && !activation && !process.argv.includes('--resend')) activation = 'pending confirmation; invitation not resent'
if (!activation) {
  const invite = await admin.auth.admin.inviteUserByEmail(email, { redirectTo: 'http://localhost:5173/auth/callback' })
  if (!invite.error && invite.data.user) {
    user = invite.data.user
    activation = 'invitation accepted by provider; receipt unverified'
  } else {
    user = await findUser()
    if (!process.argv.includes('--clipboard-on-mail-failure')) throw new Error('Invitation failed. Check mail configuration or use the documented clipboard fallback.')
    const link = await admin.auth.admin.generateLink({
      type: user ? 'recovery' : 'invite', email, options: { redirectTo: 'http://localhost:5173/auth/callback' },
    })
    if (link.error || !link.data.user || !link.data.properties?.action_link) throw new Error('Secure activation link could not be generated.')
    user = link.data.user
    await copyLink(link.data.properties.action_link)
    activation = 'private activation link copied to the Windows clipboard'
  }
}
if (!user || !/^[0-9a-f-]{36}$/i.test(user.id)) throw new Error('Invalid account identity.')
const folder = await mkdtemp(join(tmpdir(), 'unfound-bootstrap-'))
const file = join(folder, 'bootstrap.sql')
try {
  const sql = `begin;
select pg_advisory_xact_lock(hashtextextended('${campus}',0));
do $$ begin
  if not exists(select 1 from public.campuses c join public.universities u on u.id=c.university_id
    where c.id='${campus}' and c.name='Vaddeswaram' and u.name='KL University'
      and c.boundary_status='provisional' and not c.placement_policy_approved) then raise exception 'Campus mismatch'; end if;
  if not exists(select 1 from auth.users where id='${user.id}') then raise exception 'Account missing'; end if;
  if exists(select 1 from public.memberships where user_id='${user.id}' and campus_id='${campus}' and status='suspended')
    then raise exception 'Suspended account requires review'; end if;
  insert into public.profiles(user_id,display_name) values('${user.id}','Administrator')
    on conflict(user_id) do update set display_name=case when public.profiles.display_name='Student' then 'Administrator' else public.profiles.display_name end;
  insert into public.memberships(user_id,campus_id,status,verified_at) values('${user.id}','${campus}','verified',now())
    on conflict(user_id,campus_id) do update set status='verified',verified_at=coalesce(public.memberships.verified_at,now()),expires_at=null;
  insert into unfound_private.campus_roles(user_id,campus_id,role) values('${user.id}','${campus}','admin') on conflict do nothing;
  if found then insert into unfound_private.onboarding_audit(campus_id,event) values('${campus}','bootstrap'); end if;
end $$;
commit;`
  await writeFile(file, sql, { mode: 0o600 })
  await promisify(execFile)(process.execPath, [resolve('node_modules/supabase/dist/supabase.js'), 'db', 'query',
    '--remote=' + ref, '--file', file, '--yes', '--output-format', 'json'], { maxBuffer: 2_000_000 })
  console.log('Administrator provisioned. Activation status: ' + activation + '.')
} finally { await unlink(file).catch(() => {}); await rmdir(folder).catch(() => {}) }
