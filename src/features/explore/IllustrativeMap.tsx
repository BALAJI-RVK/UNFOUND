import { LocateFixed } from 'lucide-react'
import { Button } from '../../components/ui'
import type { Treasure } from '../../demo/store'

export type MapProps = { treasures: Treasure[]; selected: Treasure | null; onSelect: (t: Treasure) => void;
  onLocate?: () => void; onPlace?: (x: number, y: number) => void; placement?: { x: number; y: number; radius: number } }
// Map implementations share this interface. Coordinates are percentages of the demo canvas.
export function IllustrativeMap({ treasures, selected, onSelect, onLocate, onPlace, placement }: MapProps) {
  return <div className="map-canvas" aria-label="Illustrative campus map" onClick={onPlace ? e => {
    const rect = e.currentTarget.getBoundingClientRect()
    onPlace(Math.max(0, Math.min(100, (e.clientX - rect.left) / rect.width * 100)), Math.max(0, Math.min(100, (e.clientY - rect.top) / rect.height * 100)))
  } : undefined}>
    <svg className="map-art" viewBox="0 0 1000 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="1000" height="900" fill="#efefe9" />
      <g transform="rotate(-7 500 450)">
        <g fill="#dde6d5">
          <path d="M143 120H588V470H143Z" /><path d="M659 492H1080V765H659Z" />
          <path d="M230 620H610V860H230Z" /><path d="M-80 492H125V880H-80Z" />
        </g>
        <g fill="#e3e3dc" stroke="#c8c9c1" strokeWidth="1.5">
          <path d="M-50 130H105V350H-50Z" /><path d="M160 15H385V65H265V95H180Z" />
          <path d="M677 105H890V252H677Z" /><path d="M250 548H400V605H350V670H250Z" />
          <path d="M432 550H602V650H527V611H432Z" /><path d="M720 805H940V920H720Z" />
        </g>
        <g fill="#d2dfca"><circle cx="185" cy="206" r="18" /><circle cx="215" cy="191" r="13" />
          <circle cx="535" cy="166" r="21" /><circle cx="765" cy="522" r="24" /><circle cx="555" cy="753" r="18" /></g>
        <path d="M300 275 Q380 240 442 290 Q400 330 322 310Z" fill="#d5e3ee" stroke="#bfcedb" />
        <g fill="none" stroke="#cbccc4" strokeWidth="20">
          <path d="M-100 105H1100 M-100 483H1100 M-100 890H1100 M128 -100V1000 M628 -100V1000 M-25 -100V1000" />
        </g>
        <g fill="none" stroke="#fff" strokeWidth="15">
          <path d="M-100 105H1100 M-100 483H1100 M-100 890H1100 M128 -100V1000 M628 -100V1000 M-25 -100V1000" />
        </g>
        <path d="M145 294 Q300 307 575 278 M355 120L400 472" fill="none" stroke="#fff" strokeWidth="5" />
        <g fill="#666961" fontFamily="Inter, sans-serif" fontSize="15">
          <text x="390" y="100">North Walk</text><text x="410" y="478">University Way</text>
          <text transform="translate(137 310) rotate(90)">West Ave</text>
          <text transform="translate(638 365) rotate(90)">Foundry Ln</text>
        </g>
      </g>
    </svg>
    {treasures.filter(t => t.place.mode === 'outdoor').map(t => <button key={t.id} className={`map-marker ${selected?.id === t.id ? 'selected' : ''}`}
      style={{ left: t.place.x + '%', top: t.place.y + '%' }} onClick={() => onSelect(t)} aria-label={`Select ${t.title} search zone`}>
      <span className="map-zone" style={{ width: t.place.radius * 2, height: t.place.radius * 2 }} /><img src={t.image} alt="" />
    </button>)}
    {placement && <span className="placement-zone" style={{ left: placement.x + '%', top: placement.y + '%', width: placement.radius * 2, height: placement.radius * 2 }} />}
    <span className="gps-dot" aria-label="Illustrative device position and uncertainty" title="Demo device position and uncertainty" />
    <div className="map-credit"><span>└──┘ &nbsp; 50 m</span><span>Illustrative map</span></div>
    {onLocate && <Button variant="secondary" className="locate" aria-label="Center demo location" onClick={e => { e.stopPropagation(); onLocate() }}><LocateFixed size={19} /></Button>}
  </div>
}
