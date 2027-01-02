import { Archive, Compass, Plus, UserRound } from 'lucide-react'
import { NavLink, Link, Navigate, Outlet, useLocation } from 'react-router'
import { useDemo } from '../demo/context'

const links = [
  { to: '/explore', label: 'Explore', icon: Compass },
  { to: '/hide', label: 'Hide', icon: Plus },
  { to: '/archive', label: 'Archive', icon: Archive },
  { to: '/profile', label: 'Profile', icon: UserRound },
]
export function Shell({ guest = false }: { guest?: boolean }) {
  const { pathname } = useLocation()
  const { account, treasures, now, mode, campusName, ownerLab, canPublish } = useDemo()
  const visibleLinks = ownerLab && !canPublish ? links.filter(link => link.to !== '/hide') : links
  if (!account && !['/auth', '/auth/callback', '/auth/activate', '/membership'].includes(pathname)) return <Navigate to="/auth" replace />
  const chrome = ['/explore', '/explore/list', '/archive', '/profile'].includes(pathname)
  return <div className="app-shell">
    {ownerLab && <div className="lab-notice" role="status">Owner test lab · Isolated test environment</div>}
    {mode === 'live' && account && !ownerLab && !pathname.startsWith('/hide') &&
      <div className="lab-notice" role="status">{campusName} · Real campus mode</div>}
    {chrome && <header className="topbar">
      <Link to="/explore" className="wordmark">UNFOUND</Link>
      <nav className="desktop-nav" aria-label="Main navigation">
        {visibleLinks.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <Icon size={18} />{label}
        </NavLink>)}
      </nav>
      <span className="header-campus">{guest ? 'Guest session' : campusName} {mode === 'demo' && <span>· Provisional</span>}</span>
      {!(ownerLab && !canPublish) && <Link className="desktop-hide button button-primary" to="/hide"><Plus size={18} /> Hide</Link>}
      <span className="mobile-count">{pathname.startsWith('/explore') ? `${treasures.filter(t => t.status === 'Active' && !t.hidden && t.expires > now).length} active treasures` : pathname === '/profile' ? campusName : `${treasures.filter(t => t.status === 'Claimed' && !t.hidden).length} documented`}</span>
    </header>}
    <div className="shell-content"><Outlet /></div>
    {chrome && <nav className="mobile-nav" aria-label="Main navigation">
      {visibleLinks.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
        <Icon size={20} /><span>{label}</span>
      </NavLink>)}
    </nav>}
  </div>
}
