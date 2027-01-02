import { useState } from 'react'
import { Copy } from 'lucide-react'
import { Button, Field } from '../../components/ui'
import { ErrorMessage } from '../../components/Screen'

export function DiscoveryCodeInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return <><p>Enter the code attached to the physical treasure you found.</p>
    <Field label="Discovery code" value={value} onChange={e => onChange(e.target.value)} required
      autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={80} />
    <p className="muted">Enter the 8-character code or an older 32-character code. Letter case, spaces and hyphens are ignored.</p></>
}
export function DiscoveryCodeCard({ code, demo = false }: { code: string; demo?: boolean }) {
  const [copied, setCopied] = useState(false), [error, setError] = useState('')
  async function copy() {
    try { await navigator.clipboard.writeText(code); setCopied(true); setError('') }
    catch { setCopied(false); setError('Copy unavailable. Select and copy the code manually.') }
  }
  return <section className="outlined discovery-code-card" aria-label="Your discovery code">
    <h2>Attach this code to your treasure</h2>
    <p>Write it on a small piece of paper and place it with your hidden object. Whoever finds it can enter the code on UNFOUND to confirm their discovery.</p>
    <p className="code-note">{demo || code.length === 8 ? code : code.match(/.{1,8}/g)?.join(' ') ?? code}</p>
    <Button variant="secondary" onClick={() => void copy()}><Copy size={16} /> Copy Code</Button>
    {copied && <p role="status">Code copied.</p>}<ErrorMessage>{error}</ErrorMessage>
    <p className="muted">{demo ? 'This fictional code is for demo mode.' :
      'Save the code securely now. It is shown only on this confirmation screen and cannot be retrieved later.'}</p>
    <p className="muted">Keep it out of public photographs, titles, stories and clues.</p>
  </section>
}
