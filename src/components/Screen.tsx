import { Link } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'

export function Screen({ title, step, back = '/explore', children, action, trailing }:
  { title: string; step?: number; back?: string; children: ReactNode; action?: ReactNode; trailing?: ReactNode }) {
  return <main className="screen">
    <header className="screen-header"><Link to={back} aria-label="Back"><ArrowLeft size={20} /></Link><strong>{title}</strong><span>{trailing || (step && `Step ${step} / 3`)}</span></header>
    {step && <div className="steps" aria-label={`Step ${step} of 3`}>{[1, 2, 3].map(n => <i key={n} className={n <= step ? 'filled' : ''} />)}</div>}
    <div className="screen-body">{children}</div>{action && <footer className="screen-action">{action}</footer>}
  </main>
}
export function ActionLink({ to, children }: { to: string; children: ReactNode }) {
  return <Link className="button button-primary full" to={to}>{children}</Link>
}
export function ErrorMessage({ children }: { children: ReactNode }) {
  return children ? <p className="error-message" role="alert">{children}</p> : null
}
