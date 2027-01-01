import { useState, type FormEvent } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { ActionLink, ErrorMessage, Screen } from '../../components/Screen'
import { Button, Field } from '../../components/ui'
import { useDemo } from '../../demo/context'
import { PhotoPicker } from '../treasures/CreationFlow'
import { ArtworkRow } from '../treasures/Details'

export function Claim() {
  const { id } = useParams(), { treasures, service } = useDemo(), navigate = useNavigate()
  const t = treasures.find(x => x.id === id)
  const [code, setCode] = useState(''), [proof, setProof] = useState(''), [error, setError] = useState('')
  function submit(e: FormEvent) {
    e.preventDefault()
    try { service.claim(id || '', code, proof); navigate('/discovery/success', { state: { id } }) }
    catch (err) { setError(err instanceof Error ? err.message : 'Claim failed.') }
  }
  if (!t) return <Screen title="Claim treasure"><p>Treasure not found.</p></Screen>
  return <Screen title="Claim treasure" back={`/treasures/${t.id}`}
    action={<Button type="submit" form="claim-form" className="full">Verify & claim</Button>}>
    <ArtworkRow treasure={t} />
    <form id="claim-form" className="form-stack" onSubmit={submit}>
      <Field label="Discovery code" value={code} onChange={e => setCode(e.target.value)} required autoComplete="off" />
      <p className="muted">Demo code for this treasure · <strong>{t.code}</strong></p>
      <PhotoPicker value={proof} onChange={setProof} label="Proof photograph (optional)" />
      <ErrorMessage>{error}</ErrorMessage>
    </form>
  </Screen>
}
export function DiscoverySuccess() {
  const { state } = useLocation(), { treasures, claims, account } = useDemo()
  const t = treasures.find(x => x.id === state?.id && claims.some(c => c.treasureId === x.id && c.finderId === account?.id))
  return <Screen title="Discovery recorded" action={<ActionLink to="/archive?mine=1">View in Archive</ActionLink>}>
    {t ? <><small>Recorded today</small><h1>Discovered and archived.</h1><img className="screen-hero" src={t.image} alt={t.title} /><ArtworkRow treasure={t} /></>
      : <><h1>No recent discovery</h1><ActionLink to="/archive?mine=1">View history</ActionLink></>}
    <ActionLink to="/explore">Return to explore</ActionLink>
  </Screen>
}
export function PublishConfirmation() {
  const { state } = useLocation(), { treasures, account } = useDemo()
  const t = treasures.find(x => x.id === state?.id && x.creatorId === account?.id)
  const [copied, setCopied] = useState(false), [error, setError] = useState('')
  return <Screen title="Publish confirmation" action={<ActionLink to="/my-treasures">View my treasures</ActionLink>}>
    {t ? <><h1>{state?.edited ? 'Changes saved.' : 'Treasure published.'}</h1>
      <div className="outlined"><small>Discovery code · Creator copy</small><p className="code-note">{t.code}</p>
        <Button variant="secondary" onClick={async () => {
          try { await navigator.clipboard.writeText(t.code); setCopied(true) } catch { setError('Copy unavailable. Select the code manually.') }
        }}>{copied ? 'Copied' : 'Copy code'}</Button><ErrorMessage>{error}</ErrorMessage></div>
      <ArtworkRow treasure={t} /></> : <p>No recent publication.</p>}
    <ActionLink to="/explore">Return to explore</ActionLink>
  </Screen>
}
