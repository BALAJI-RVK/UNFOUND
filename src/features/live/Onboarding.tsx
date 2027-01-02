import { useState, type FormEvent } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Field } from '../../components/ui'
import { ErrorMessage } from '../../components/Screen'
import { onboarding, type AccessFields } from '../../services/onboarding'
import { accessFieldsSchema } from '../../services/onboarding-model'
import { issueInvitation } from '../../services/access-gateway'
import { getSupabaseClient } from '../../lib/supabase'
import { z } from '../../lib/validation.ts'

export function AccessForm({ submit, label }: { submit: (fields: AccessFields) => Promise<void>; label: string }) {
  const [fields, setFields] = useState<AccessFields>({ name: '', email: '', student: '' })
  const [exception, setException] = useState(false)
  const expected = fields.student.trim().toLowerCase() + '@kluniversity.in'
  const email = exception ? fields.email : fields.student.trim() ? expected : ''
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [done, setDone] = useState(false)
  async function send(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const parsed = accessFieldsSchema.safeParse({ ...fields, email: email.trim() })
    if (!parsed.success) { setError('Enter a valid name, email and student ID using letters, numbers, dots, slashes, underscores or hyphens.'); return }
    setBusy(true); setError('')
    try {
      await submit(parsed.data)
      setFields({ name: '', email: '', student: '' }); setDone(true)
    } catch (err) { setError(err instanceof Error ? err.message : 'Please retry.') }
    finally { setBusy(false) }
  }
  if (done) return <p role="status">If eligible, your request will be reviewed. An invitation can follow approval.</p>
  return <form className="form-stack" onSubmit={send}>
    <Field label="Full name" autoComplete="name" value={fields.name} minLength={2} maxLength={80} required onChange={e => setFields({ ...fields, name: e.target.value })} />
    <Field label="University student ID" value={fields.student} minLength={3} maxLength={40} required onChange={e => setFields({ ...fields, student: e.target.value })} />
    <Field label="University email" type="email" autoComplete="email" value={email} maxLength={254} required readOnly={!exception}
      onChange={e => setFields({ ...fields, email: e.target.value })} />
    <label className="check-row"><input type="checkbox" checked={exception} onChange={e => setException(e.target.checked)} />
      My university email follows a different format</label>
    {exception && <small className="muted">An administrator must verify this exception.</small>}
    <ErrorMessage>{error}</ErrorMessage><Button type="submit" disabled={busy}>{busy ? 'Submitting…' : label}</Button>
  </form>
}

export function ConfirmAction({ label, title, description, action, disabled = false }: {
  label: string; title: string; description: string; action: () => Promise<void>; disabled?: boolean
}) {
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('')
  async function confirm() {
    if (busy) return
    setBusy(true); setError('')
    try { await action(); setOpen(false) }
    catch (err) { setError(err instanceof Error ? err.message : 'Action failed.') }
    finally { setBusy(false) }
  }
  return <Dialog.Root open={open} onOpenChange={value => { if (!busy) { setOpen(value); setError('') } }}>
    <Dialog.Trigger asChild><Button variant="danger" disabled={disabled}>{label}</Button></Dialog.Trigger>
    <Dialog.Portal><Dialog.Overlay className="overlay" /><Dialog.Content className="dialog">
      <Dialog.Title>{title}</Dialog.Title><Dialog.Description className="muted">{description}</Dialog.Description>
      <ErrorMessage>{error}</ErrorMessage><div className="chips">
        <Dialog.Close asChild><Button variant="secondary" disabled={busy}>Cancel</Button></Dialog.Close>
        <Button variant="danger" disabled={busy} onClick={() => void confirm()}>{busy ? 'Working…' : 'Confirm'}</Button>
      </div>
    </Dialog.Content></Dialog.Portal>
  </Dialog.Root>
}

export function LiveOnboarding({ campus, user, jwt, initialTab = 'requests' }: { campus: string; user: string; jwt: string; initialTab?: 'requests' | 'students' | 'invite' }) {
  const query = useQueryClient()
  const [tab, setTab] = useState<'requests' | 'students' | 'invite'>(initialTab)
  const [offset, setOffset] = useState(0), [busy, setBusy] = useState(false), [notice, setNotice] = useState(''), [error, setError] = useState('')
  const [link, setLink] = useState(''), [copied, setCopied] = useState(false)
  const key = ['live', user, 'onboarding', campus]
  const requests = useQuery({ queryKey: [...key, 'requests', offset], queryFn: () => onboarding.requests(campus, offset), enabled: tab === 'requests' })
  const students = useQuery({ queryKey: [...key, 'students', offset], queryFn: () => onboarding.students(campus, offset), enabled: tab === 'students' })
  const invitations = useQuery({ queryKey: [...key, 'invitations'], queryFn: async () => {
    const client = getSupabaseClient()
    if (!client) throw new Error('Unavailable')
    const { data, error } = await client.rpc('admin_manual_invitations', { p_campus: campus })
    if (error) throw new Error('Unavailable')
    return z.array(z.object({ id: z.string().uuid(), request_id: z.string().nullable(), target_user: z.string().nullable(),
      kind: z.enum(['creator', 'recovery']), status: z.enum(['issued', 'redeeming', 'redeemed', 'revoked', 'failed', 'expired']),
      expires_at: z.string() })).parse(data)
  } })
  async function refresh() { await query.invalidateQueries({ queryKey: key }) }
  async function send(target: { request?: string; user?: string }) {
    setBusy(true); setError(''); setNotice(''); setLink(''); setCopied(false)
    try {
      const result = await issueInvitation(jwt, campus, target)
      setLink(location.origin + '/auth/activate#token=' + result.token); setCopied(false)
      setNotice('Private link created. Share it securely before ' + new Date(result.expires_at).toLocaleTimeString() + '.')
    } catch (err) { setError(err instanceof Error ? err.message : 'Invitation failed.') }
    finally { setBusy(false); await refresh() }
  }
  async function direct(fields: AccessFields) {
    const id = await onboarding.create(campus, fields)
    if (!id) throw new Error('Invitation record could not be created.')
    setTab('requests'); setOffset(0)
    setNotice('Request created. Verify the student before issuing an invitation.')
    await refresh()
  }
  const active = tab === 'requests' ? requests : students
  return <section className="form-stack" aria-label="Student onboarding">
    <div className="chips">{(['requests', 'students', 'invite'] as const).map(t => <Button key={t} variant={tab === t ? 'primary' : 'secondary'}
      onClick={() => { setTab(t); setOffset(0); setNotice(''); setError('') }}>{t === 'requests' ? 'Access requests' : t === 'students' ? 'Students' : 'Direct invite'}</Button>)}</div>
    {notice && <p role="status">{notice}</p>}<ErrorMessage>{error}</ErrorMessage>
    {link && <div className="outlined form-stack"><label className="field">Private activation link
      <input readOnly value={link} onFocus={e => e.target.select()} /></label>
      <div className="chips"><Button variant="secondary" onClick={async () => {
        try { await navigator.clipboard.writeText(link); setCopied(true) } catch { setError('Copy unavailable. Select the link manually.') }
      }}>{copied ? 'Copied' : 'Copy link'}</Button><Button variant="ghost" onClick={() => setLink('')}>Dismiss link</Button></div>
      <p className="muted">Anyone with this link can activate the account. Share it privately.</p></div>}
    {tab === 'invite' ? <><h2>Invite a student</h2><AccessForm submit={direct} label="Create invitation" /></> : <>
      {active.isPending && <p role="status">Loading…</p>}
      {active.error && <><ErrorMessage>Unable to load this list.</ErrorMessage><Button variant="secondary" onClick={() => void active.refetch()}>Retry</Button></>}
      {tab === 'requests' && requests.data?.map(r => <article className="outlined management-card" key={r.id}>
        <small className="accent">{r.status === 'pending' && r.verification_status === 'additional_required' ? 'Additional verification required' : r.status}
          {' · '}{r.activated ? 'Activated' : r.verification_status}</small>
        <strong>{r.full_name}</strong><p className="muted">{r.email} · {r.student_id}</p>
        <div className="chips">{(r.status === 'pending' || r.status === 'approved' && !r.activated) && <>
          {r.verification_status !== 'verified' ? <>
            <ConfirmAction label="Verify manually" title="Confirm independent student verification"
              description="Confirm the name and student ID using an institution-authorized source. An email suffix alone is insufficient."
              action={async () => { await onboarding.review(campus, r.id, 'verified'); await refresh() }} />
            <ConfirmAction label="Verify from directory" title="Confirm directory verification"
              description="Confirm identity against a current, institution-authorized directory record."
              action={async () => { await onboarding.review(campus, r.id, 'verified', 'directory'); await refresh() }} />
          </> : <>
            <Button disabled={busy} onClick={() => void send({ request: r.id })}>Approve & create link</Button>
            <ConfirmAction label="Approve existing account" title="Approve existing account?"
              description="Use only when the student already has a confirmed UNFOUND account."
              action={async () => { await onboarding.approveExisting(campus, r.id); await refresh() }} />
            <Button variant="secondary" onClick={() => void onboarding.review(campus, r.id, 'additional_required')
              .then(refresh).catch(() => setError('Review could not be updated.'))}>Require more verification</Button>
          </>}
          <ConfirmAction label="Reject" title="Reject access request?" description="This request will be marked rejected. No invitation will be sent."
            action={async () => { await onboarding.reject(campus, r.id); await refresh() }} />
        </>}</div>
      </article>)}
      {tab === 'students' && students.data?.map(s => <article className="outlined management-card" key={s.user_id}>
        <strong>{s.display_name}</strong><p className="muted">{s.email}{s.student_id ? ` · ${s.student_id}` : ''}</p>
        <small>{s.status}{s.admin ? ' · Administrator' : ''}</small>
        {s.status === 'verified' && s.user_id !== user && <ConfirmAction label="Suspend access" title="Suspend campus access?"
          description="This immediately revokes access to protected campus resources, including existing sessions."
          action={async () => { await onboarding.suspend(campus, s.user_id); await refresh() }} />}
        {s.status === 'verified' && !s.admin && s.user_id !== user && <ConfirmAction label="Issue recovery link"
          title="Verify identity before recovery" description="Confirm the student's identity independently. This link can reset their password and revoke existing sessions."
          action={async () => { await send({ user: s.user_id }) }} />}
      </article>)}
      {active.isSuccess && active.data.length === 0 && <p role="status">No entries.</p>}
      <div className="chips"><Button variant="secondary" disabled={!offset} onClick={() => setOffset(Math.max(0, offset - 100))}>Previous</Button>
        <Button variant="secondary" disabled={!active.data || active.data.length < 100} onClick={() => setOffset(offset + 100)}>Next</Button></div>
    </>}
    <h2>Invitation status</h2>
    {invitations.isPending && <p role="status">Loading invitations…</p>}
    {invitations.error && <ErrorMessage>Unable to load invitations.</ErrorMessage>}
    {invitations.data?.map(i => <article className="outlined management-card" key={i.id}>
      <strong>{i.kind} · {i.status}</strong><small>Expires {new Date(i.expires_at).toLocaleString()}</small>
      {i.status === 'issued' && <ConfirmAction label="Revoke link" title="Revoke invitation?"
        description="The link will stop working immediately." action={async () => {
          const client = getSupabaseClient()
          const result = await client?.rpc('admin_revoke_manual_invitation', { p_campus: campus, p_id: i.id })
          if (!result || result.error) throw new Error('Revocation failed.')
          setLink(''); await refresh()
        }} />}
    </article>)}
  </section>
}
