import { useId, useState, type KeyboardEvent } from 'react'
import { ChevronDown } from 'lucide-react'

export function BuildingSelector({ buildings, value, onChange }: {
  buildings: { id: string; name: string }[]; value: string; onChange: (id: string) => void
}) {
  const id = useId(), [open, setOpen] = useState(false), [query, setQuery] = useState(''), [active, setActive] = useState(0)
  const selected = value === 'other' ? 'Other Building' : buildings.find(b => b.id === value)?.name ?? ''
  const matches = buildings.filter(b => b.name.toLowerCase().includes(query.trim().toLowerCase()))
  const options = [...matches, { id: 'other', name: 'Other Building' }]
  function choose(index: number) {
    const option = options[index]
    if (!option) return
    onChange(option.id); setOpen(false); setQuery(''); setActive(0)
  }
  function keyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') { setOpen(false); setQuery(''); return }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!open) { setOpen(true); setQuery(''); setActive(0); return }
      setActive(i => (i + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length)
    } else if (e.key === 'Enter' && open) { e.preventDefault(); choose(active) }
  }
  return <div className="building-selector" onBlur={e => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) { setOpen(false); setQuery('') }
  }}>
    <label className="field" htmlFor={`${id}-input`}>Building</label>
    <div className="building-input"><input id={`${id}-input`} role="combobox" aria-autocomplete="list" aria-expanded={open}
      aria-controls={open ? `${id}-list` : undefined} aria-activedescendant={open ? `${id}-option-${active}` : undefined}
      value={open ? query : selected} placeholder={selected || 'Search buildings'}
      onFocus={() => { setOpen(true); setQuery(''); setActive(0) }} onClick={() => { if (!open) { setOpen(true); setQuery(''); setActive(0) } }}
      onChange={e => { setQuery(e.target.value); setOpen(true); setActive(0) }} onKeyDown={keyDown} />
      <ChevronDown size={18} aria-hidden="true" /></div>
    {open && <div className="building-options">
      {!matches.length && <p role="status">No matching buildings. You can choose Other Building.</p>}
      <div id={`${id}-list`} role="listbox" aria-label="Buildings">{options.map((b, i) => <button key={b.id} type="button"
        role="option" id={`${id}-option-${i}`} aria-selected={value === b.id} data-active={active === i}
        tabIndex={-1} onMouseDown={e => e.preventDefault()} onClick={() => choose(i)}>{b.name}</button>)}</div>
    </div>}
  </div>
}
