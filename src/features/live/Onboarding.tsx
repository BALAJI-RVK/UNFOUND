import { useState, type FormEvent } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Field } from '../../components/ui'
import { ErrorMessage } from '../../components/Screen'
import { onboarding, type AccessFields } from '../../services/onboarding'
import { accessFieldsSchema } from '../../services/onboarding-model'

export function AccessForm({ submit, label }: { submit: (fields: AccessFields) => Promise<void>; label: string }) {
  const [fields, setFields] = useState<AccessFields>({ name: '', email: '', student: '' })
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [done, setDone] = useState(false)
  async function send(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const parsed = accessFieldsSchema.safeParse({ ...fields, email: fields.email.trim() })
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
    <Field label="Email address" type="email" autoComplete="email" value={fields.email} maxLength={254} required onChange={e => setFields({ ...fields, email: e.target.value })} />
    <Field label="University student ID" value={fields.student} minLength={3} maxLength={40} required onChange={e => setFields({ ...fields, student: e.target.value })} />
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

export function LiveOnboarding({ campus, user }: { campus: string; user: string }) {
  const query = useQueryClient()
  const [tab, setTab] = useState<'requests' | 'students' | 'invite'>('requests')
  const [offset, setOffset] = useState(0), [busy, setBusy] = useState(false), [notice, setNotice] = useState(''), [error, setError] = useState('')
  const key = ['live', user, 'onboarding', campus]
  const requests = useQuery({ queryKey: [...key, 'requests', offset], queryFn: () => onboarding.requests(campus, offset), enabled: tab === 'requests' })
  const students = useQuery({ queryKey: [...key, 'students', offset], queryFn: () => onboarding.students(campus, offset), enabled: tab === 'students' })
  async function refresh() { await query.invalidateQueries({ queryKey: key }) }
  async function send(id: string) {
    setBusy(true); setError(''); setNotice('')
    try {
      const result = await onboarding.invite(campus, id)
      setNotice(result.delivery === 'existing_account' ? 'Existing confirmed account checked.' : 'Invitation accepted by the email provider. Receipt is unverified.')
    } catch (err) { setError(err instanceof Error ? err.message : 'Invitation failed.') }
    finally { setBusy(false); await refresh() }
  }
  async function direct(fields: AccessFields) {
    const id = await onboarding.create(campus, fields)
    if (!id) throw new Error('Invitation record could not be created.')
    setTab('requests'); setOffset(0)
    await send(id)
  }
  const active = tab === 'requests' ? requests : students
  return <section className="form-stack" aria-label="Student onboarding">
    <div className="chips">{(['requests', 'students', 'invite'] as const).map(t => <Button key={t} variant={tab === t ? 'primary' : 'secondary'}
      onClick={() => { setTab(t); setOffset(0); setNotice(''); setError('') }}>{t === 'requests' ? 'Access requests' : t === 'students' ? 'Students' : 'Direct invite'}</Button>)}</div>
    {notice && <p role="status">{notice}</p>}<ErrorMessage>{error}</ErrorMessage>
    {tab === 'invite' ? <><h2>Invite a student</h2><AccessForm submit={direct} label="Create invitation" /></> : <>
      {active.isPending && <p role="status">Loading…</p>}
      {active.error && <><ErrorMessage>Unable to load this list.</ErrorMessage><Button variant="secondary" onClick={() => void active.refetch()}>Retry</Button></>}
      {tab === 'requests' && requests.data?.map(r => <article className="outlined management-card" key={r.id}>
        <small className="accent">{r.status} · {r.activated ? 'Activated' : r.delivery}</small>
        <strong>{r.full_name}</strong><p className="muted">{r.email} · {r.student_id}</p>
        <div className="chips">{r.status === 'pending' && <>
          <Button disabled={busy} onClick={() => void send(r.id)}>Approve & invite</Button>
          <ConfirmAction label="Reject" title="Reject access request?" description="This request will be marked rejected. No invitation will be sent."
            action={async () => { await onboarding.reject(campus, r.id); await refresh() }} />
        </>}{r.status === 'approved' && !r.activated && <Button variant="secondary" disabled={busy} onClick={() => void send(r.id)}>Retry invitation</Button>}</div>
      </article>)}
      {tab === 'students' && students.data?.map(s => <article className="outlined management-card" key={s.user_id}>
        <strong>{s.display_name}</strong><p className="muted">{s.email}{s.student_id ? ` · ${s.student_id}` : ''}</p>
        <small>{s.status}{s.admin ? ' · Administrator' : ''}</small>
        {s.status === 'verified' && s.user_id !== user && <ConfirmAction label="Suspend access" title="Suspend campus access?"
          description="This immediately revokes access to protected campus resources, including existing sessions."
          action={async () => { await onboarding.suspend(campus, s.user_id); await refresh() }} />}
      </article>)}
      {active.isSuccess && active.data.length === 0 && <p role="status">No entries.</p>}
      <div className="chips"><Button variant="secondary" disabled={!offset} onClick={() => setOffset(Math.max(0, offset - 100))}>Previous</Button>
        <Button variant="secondary" disabled={!active.data || active.data.length < 100} onClick={() => setOffset(offset + 100)}>Next</Button></div>
    </>}
  </section>
}
