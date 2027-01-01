import { Archive, Compass, Plus, UserRound } from 'lucide-react'
import { NavLink, Link, Outlet, useLocation } from 'react-router'

const links = [
  { to: '/explore', label: 'Explore', icon: Compass },
  { to: '/hide', label: 'Hide', icon: Plus },
  { to: '/archive', label: 'Archive', icon: Archive },
  { to: '/profile', label: 'Profile', icon: UserRound },
]
export function Shell() {
  const { pathname } = useLocation()
  const chrome = ['/explore', '/explore/list', '/archive', '/profile'].includes(pathname)
  return <div className="app-shell">
    {chrome && <header className="topbar">
      <Link to="/explore" className="wordmark">UNFOUND</Link>
      <nav className="desktop-nav" aria-label="Main navigation">
        {links.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <Icon size={18} />{label}
        </NavLink>)}
      </nav>
      <span className="header-campus">North Campus <span>· Illustrative</span></span>
      <Link className="desktop-hide button button-primary" to="/hide"><Plus size={18} /> Hide</Link>
      <span className="mobile-count">{pathname.startsWith('/explore') ? '4 active zones' : pathname === '/profile' ? 'North Campus' : 'Documented finds'}</span>
    </header>}
    <div className="shell-content"><Outlet /></div>
    {chrome && <nav className="mobile-nav" aria-label="Main navigation">
      {links.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
        <Icon size={20} /><span>{label}</span>
      </NavLink>)}
    </nav>}
  </div>
}
