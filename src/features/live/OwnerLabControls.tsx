import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { Button, Field } from '../../components/ui'
import { ErrorMessage } from '../../components/Screen'
import { useLive } from '../../services/live/LiveProvider'
import { ownerLab } from '../../services/owner-lab'
import { homeCampusId, ownerLabId } from '../../geo/owner-lab'
import { ConfirmAction } from './Onboarding'
import { issueLabInvitation } from '../../services/access-gateway'

export function OwnerLabControls() {
  const live = useLive(), navigate = useNavigate()
  const [email, setEmail] = useState(''), [error, setError] = useState(''), [notice, setNotice] = useState(''), [busy, setBusy] = useState(false)
  const [offset, setOffset] = useState(0)
  const [inviteEmail, setInviteEmail] = useState(''), [link, setLink] = useState(''), [copied, setCopied] = useState(false)
  const inLab = live.campus?.id === ownerLabId
  const homeAdmin = live.campus?.id === homeCampusId && live.admin
  const allowed = live.campuses.some(c => c.id === ownerLabId)
  const inventory = useQuery({ queryKey: ['owner-lab-inventory', live.session?.user.id, offset],
    queryFn: () => ownerLab.inventory(offset), enabled: inLab && live.admin })
  if (!inLab && !homeAdmin && !allowed) return null
  async function enter() {
    setBusy(true); setError('')
    try {
      const id = homeAdmin ? await ownerLab.enter() : ownerLabId
      await live.refresh(); live.selectCampus(id); navigate('/explore')
    } catch (e) { setError(e instanceof Error ? e.message : 'Test access unavailable.') }
    finally { setBusy(false) }
  }
  async function participant(enabled: boolean) {
    await ownerLab.participant(email.trim(), enabled)
    setNotice(enabled ? 'Test participant authorized.' : 'Test access revoked.'); setEmail('')
  }
  function submit(e: FormEvent) { e.preventDefault(); setNotice(''); setError('') }
  async function invite(e: FormEvent) {
    e.preventDefault()
    if (!live.session || busy) return
    setBusy(true); setError(''); setNotice(''); setLink(''); setCopied(false)
    try {
      const result = await issueLabInvitation(live.session.access_token, inviteEmail.trim())
      setLink(location.origin + '/auth/activate#token=' + result.token)
      setNotice('Private test invitation created. It expires in 30 minutes.'); setInviteEmail('')
    } catch { setError('Invitation could not be created. Use a new email address or check your administrator access.') }
    finally { setBusy(false) }
  }
  return <section className="settings-group"><h2>Owner test lab</h2>
    <p className="muted">Isolated synthetic geography. Test records use the live services.</p>
    {inLab ? live.campuses.some(c => c.id === homeCampusId) && <Button variant="secondary" onClick={() => { live.selectCampus(homeCampusId); navigate('/explore') }}>Return to campus</Button>
      : <Button variant="secondary" disabled={busy} onClick={() => void enter()}>Open test lab</Button>}
    {homeAdmin && <form className="form-stack" onSubmit={submit}>
      <Field label="Verified participant email" type="email" value={email} onChange={e => setEmail(e.target.value)} />
      <div className="chips">{([true, false] as const).map(enabled => <ConfirmAction key={String(enabled)}
        label={enabled ? 'Authorize participant' : 'Revoke participant'} title={enabled ? 'Authorize test access?' : 'Revoke test access?'}
        description="This changes access to the isolated test lab only." disabled={!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)}
        action={() => participant(enabled)} />)}</div>
    </form>}
    {homeAdmin && <form className="form-stack" onSubmit={invite}>
      <h3>Invite a test explorer</h3>
      <p className="muted">Creates a seven-day explorer account with lab access only. It cannot publish.</p>
      <Field label="New test account email" type="email" value={inviteEmail} onChange={e => setInviteEmail(e.target.value)} required />
      <Button type="submit" variant="secondary" disabled={busy}>Create test invitation</Button>
      {link && <><Field label="Private activation link" value={link} readOnly onFocus={e => e.target.select()} />
        <div className="chips"><Button variant="secondary" onClick={async () => {
          try { await navigator.clipboard.writeText(link); setCopied(true) }
          catch { setError('Copy unavailable. Select the link manually.') }
        }}>{copied ? 'Copied' : 'Copy invitation'}</Button>
        <Button variant="ghost" onClick={() => setLink('')}>Dismiss link</Button></div>
        <p className="muted">Share privately with the tester. Anyone with the link can activate the account.</p></>}
    </form>}
    {inLab && live.admin && <div className="form-stack"><h3>Test records</h3>
      {inventory.isPending && <p role="status">Loading test records…</p>}
      {inventory.error && <ErrorMessage>Test inventory could not be loaded.</ErrorMessage>}
      {inventory.data?.length === 0 && <p>No test records.</p>}
      {inventory.data?.map(item => <article className="outlined management-card" key={item.id}>
        <strong>{item.title}</strong><small>{item.state}</small>
        <ConfirmAction label="Delete test treasure" title="Delete this test treasure?"
          description="This removes the isolated listing, claims and unshared images."
          action={async () => {
            const pending = await ownerLab.remove(item.id)
            setNotice(pending ? 'Listing removed. Image cleanup is queued.' : 'Test treasure removed.')
            await inventory.refetch(); await live.refresh()
          }} />
      </article>)}
      <div className="chips"><Button variant="secondary" disabled={!offset} onClick={() => setOffset(Math.max(0, offset - 100))}>Previous</Button>
        <Button variant="secondary" disabled={(inventory.data?.length ?? 0) < 100} onClick={() => setOffset(offset + 100)}>Next</Button></div>
    </div>}
    <ErrorMessage>{error}</ErrorMessage>{notice && <p role="status">{notice}</p>}
  </section>
}
