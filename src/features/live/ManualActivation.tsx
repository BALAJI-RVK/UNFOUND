import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Button, Field } from '../../components/ui'
import { ErrorMessage, Screen } from '../../components/Screen'
import { redeemInvitation } from '../../services/access-gateway'

export function Activate() {
  const [token] = useState(() => new URLSearchParams(location.hash.slice(1)).get('token') ?? '')
  const [password, setPassword] = useState(''), [confirm, setConfirm] = useState('')
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [done, setDone] = useState(false)
  useEffect(() => { if (location.hash) history.replaceState(history.state, '', location.pathname + location.search) }, [])
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (password.length < 12 || password.length > 128 || password !== confirm) {
      setError('Use 12–128 characters and matching passwords.'); return
    }
    setBusy(true); setError('')
    try { await redeemInvitation(token, password); setPassword(''); setConfirm(''); setDone(true) }
    catch { setError('This invitation is invalid, expired or already used. Ask your administrator for help.') }
    finally { setBusy(false) }
  }
  return <Screen title="Account activation" back="/auth">
    {done ? <><h1>Account ready.</h1><p role="status">Sign in with your login identifier and password.</p>
      <Link className="button button-primary" to="/auth">Sign in</Link></> : /^[0-9a-f]{64}$/.test(token)
      ? <form className="form-stack" onSubmit={submit}><h1>Choose your password</h1>
        <Field label="New password" type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} required />
        <Field label="Confirm password" type="password" autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} required />
        <ErrorMessage>{error}</ErrorMessage><Button type="submit" disabled={busy}>{busy ? 'Activating…' : 'Activate account'}</Button></form>
      : <><ErrorMessage>Open the complete invitation supplied by your administrator.</ErrorMessage><Link to="/auth">Return to sign in</Link></>}
  </Screen>
}
