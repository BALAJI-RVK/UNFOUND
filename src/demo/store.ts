import { campus, demoCenters } from '../geo/campus.ts'
import { zoneWithin, type LngLat } from '../geo/geometry.ts'

export const categories = ['Letters', 'Stories', 'Art', 'Objects'] as const
export const difficulties = ['Easy', 'Moderate', 'Challenging'] as const
export const statuses = ['Active', 'Claimed', 'Missing', 'Expired'] as const
export type Category = typeof categories[number]
export type Difficulty = typeof difficulties[number]
export type Status = typeof statuses[number]
export type Role = 'student' | 'admin'
export type Account = { id: string; name: string; handle: string; role: Role }
export type Place = { mode: 'outdoor' | 'indoor'; center: LngLat; radius: number; building: string; floor: string; room: string; description?: string; buildingPosition?: LngLat }
export type Treasure = {
  id: string; title: string; category: Category; story: string; clues: string[]; difficulty: Difficulty
  creatorId: string; creatorName: string; anonymous: boolean; image: string; place: Place
  status: Status; expires: number; code: string; hidden?: boolean; pendingDiscovery?: boolean
  requiresConfirmation?: boolean; claimStatus?: 'pending' | 'confirmed' | 'rejected' | null
}
export type Draft = Pick<Treasure, 'title' | 'category' | 'story' | 'clues' | 'difficulty' | 'anonymous' | 'image' | 'place' | 'expires'>
export type Claim = { treasureId: string; finderId: string; date: number; proof: string }
export type Report = { id: string; treasureId: string; reporterId: string; reason: string; details: string; status: 'Open' | 'Dismissed' | 'Removed' }
export type Snapshot = { account: Account | null; treasures: Treasure[]; claims: Claim[]; reports: Report[]; credit: boolean }
export const accounts: Account[] = [
  { id: 'student', name: 'Rohan Kulkarni', handle: 'rohan.k', role: 'student' },
  { id: 'maya', name: 'Maya Lin-Kuo', handle: 'maya.l', role: 'student' },
  { id: 'admin', name: 'Campus Moderator', handle: 'moderator', role: 'admin' },
]
export const buildings = ['Design Studio', 'Library', 'Arts Block']
export const defaultPlace = (): Place => ({ mode: 'outdoor', center: [...demoCenters[0]], radius: 30, building: buildings[0], floor: '1', room: '' })
const seed = (id: string, title: string, category: Category, radius: number, center: LngLat, story: string): Treasure => ({
  id, title, category, story, image: `/artworks/${id}.jpg`, difficulty: 'Moderate',
  clues: ['Look along the public courtyard path.', 'Check the sheltered edge near the steps.'],
  creatorId: 'maya', creatorName: 'Maya Lin-Kuo', anonymous: false, status: 'Active',
  expires: Date.now() + 30 * 86400000, code: id === 'terracotta' ? 'UNF-482-K9' : `UNF-${id.toUpperCase()}`,
  place: { ...defaultPlace(), center: [...center], radius },
})
export function initialState(): Snapshot {
  const items = [
    seed('terracotta', 'Terracotta Relief No. 4', 'Art', 30, demoCenters[0], 'Fired from raw stoneware and unglazed so it weathers alongside the courtyard concrete.'),
    seed('zine', 'South Terrace Zine', 'Stories', 30, demoCenters[1], 'A small printed field journal left along the terrace.'),
    seed('brass', 'Courtyard Brass Plaque', 'Objects', 40, demoCenters[2], 'An etched brass study placed near the courtyard.'),
    seed('basalt', 'East Lawn Monolith', 'Art', 45, demoCenters[3], 'A faceted stone study resting near the lawn.'),
  ]
  const own = { ...items[2], id: 'personal', title: 'Brass Index Study', image: '/artworks/brass.jpg',
    place: { ...items[2].place, center: demoCenters[4] }, creatorId: 'student', creatorName: accounts[0].name, code: 'UNF-915-K2' }
  items[3].anonymous = true
  items.push(own, { ...own, id: 'missing', title: 'Terrace Study', status: 'Missing' },
    { ...own, id: 'expired', title: 'Archive Study', status: 'Expired' },
    { ...items[1], id: 'archived', title: 'Field Notes on Stairs', status: 'Claimed' })
  return { account: accounts[0], treasures: items, claims: [{ treasureId: 'archived', finderId: 'student', date: Date.now(), proof: '' }],
    reports: [
      { id: 'sample-report-1', treasureId: 'basalt', reporterId: 'maya', reason: 'Safety concern', details: 'Check the placement near the service path.', status: 'Open' },
      { id: 'sample-report-2', treasureId: 'brass', reporterId: 'maya', reason: 'Clue accuracy', details: 'The clue may refer to the wrong courtyard.', status: 'Open' },
    ], credit: true }
}
// This interface is a local demonstration contract. It provides no security boundary.
export interface TreasureService {
  getSnapshot: () => Snapshot
  subscribe: (listener: () => void) => () => void
  signIn: (id: string) => void
  signOut: () => void
  publish: (draft: Draft) => Treasure
  update: (id: string, changes: Partial<Draft>) => void
  setStatus: (id: string, status: 'Missing' | 'Expired') => void
  claim: (id: string, code: string, proof: string) => void
  report: (id: string, reason: string, details: string) => void
  moderate: (id: string, action: 'Dismissed' | 'Removed') => void
  setCredit: (value: boolean) => void
  reset: () => void
}
export function createDemoService(): TreasureService {
  const requireConnection = () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('Connect to the network to continue.')
  }
  let state = initialState()
  const listeners = new Set<() => void>()
  const emit = (next: Snapshot) => { state = next; listeners.forEach(fn => fn()) }
  const account = () => { if (!state.account) throw new Error('Choose a demo account first.'); return state.account }
  const find = (id: string) => { const t = state.treasures.find(x => x.id === id); if (!t) throw new Error('Treasure not found.'); return t }
  const replace = (t: Treasure) => emit({ ...state, treasures: state.treasures.map(x => x.id === t.id ? t : x) })
  const validate = (d: Draft) => {
    if (d.title.trim().length < 3 || d.title.length > 80) throw new Error('Use a title of 3 to 80 characters.')
    if (d.story.trim().length < 10 || d.story.length > 1000) throw new Error('Use a story of 10 to 1,000 characters.')
    if (!d.clues.length || d.clues.some(c => !c.trim() || c.length > 200)) throw new Error('Add at least one clue, up to 200 characters each.')
    if (!categories.includes(d.category) || !difficulties.includes(d.difficulty)) throw new Error('Choose a valid category and difficulty.')
    if (!Number.isFinite(d.place.radius) || d.place.radius < 5 || d.place.radius > 100) throw new Error('Choose a radius from 5 to 100 m.')
    if (d.place.mode === 'outdoor' && !zoneWithin(campus.boundary, d.place.center, d.place.radius)) throw new Error('Choose a search area inside the provisional campus boundary.')
    if (d.place.mode === 'indoor' && (!buildings.includes(d.place.building) || !d.place.floor)) throw new Error('Choose a building and floor.')
    if (d.expires <= Date.now()) throw new Error('Choose a future expiry.')
  }
  return {
    getSnapshot: () => state,
    subscribe: fn => { listeners.add(fn); return () => { listeners.delete(fn) } },
    signIn: id => { const a = accounts.find(x => x.id === id); if (!a) throw new Error('Unknown demo account.'); emit({ ...state, account: a }) },
    signOut: () => emit({ ...state, account: null }),
    publish: draft => {
      requireConnection()
      const a = account(); validate(draft)
      if (state.treasures.filter(t => t.creatorId === a.id && t.status === 'Active').length >= 3) throw new Error('You can have at most three active treasures.')
      const id = crypto.randomUUID()
      const t: Treasure = { ...draft, title: draft.title.trim(), id, creatorId: a.id, creatorName: a.name, status: 'Active',
        code: 'UNF-' + id.slice(0, 8).toUpperCase() }
      emit({ ...state, treasures: [t, ...state.treasures] }); return t
    },
    update: (id, changes) => {
      const a = account(), t = find(id)
      if (t.creatorId !== a.id || t.status !== 'Active') throw new Error('Only your active treasures can be edited.')
      const next = { ...t, ...changes }; validate(next); replace(next)
    },
    setStatus: (id, status) => {
      const a = account(), t = find(id)
      if (t.creatorId !== a.id || t.status !== 'Active') throw new Error('Only your active treasures can be changed.')
      replace({ ...t, status })
    },
    claim: (id, code, proof) => {
      requireConnection()
      const a = account(), t = find(id)
      if (t.hidden || t.status !== 'Active' || t.expires <= Date.now() || state.claims.some(c => c.treasureId === id)) throw new Error('This treasure is no longer available.')
      if (t.creatorId === a.id) throw new Error('You cannot claim your own treasure.')
      if (code.replace(/[\s-]/g, '').toUpperCase() !== t.code.replace(/[\s-]/g, '').toUpperCase()) throw new Error('Code does not match this treasure.')
      emit({ ...state, treasures: state.treasures.map(x => x.id === id ? { ...x, status: 'Claimed' } : x),
        claims: [{ treasureId: id, finderId: a.id, date: Date.now(), proof }, ...state.claims] })
    },
    report: (id, reason, details) => {
      const a = account(); find(id)
      if (!reason || details.length > 500) throw new Error('Choose a reason and keep details under 500 characters.')
      if (state.reports.some(r => r.treasureId === id && r.reporterId === a.id && r.status === 'Open')) throw new Error('You already have an open report for this treasure.')
      emit({ ...state, reports: [{ id: crypto.randomUUID(), treasureId: id, reporterId: a.id, reason, details, status: 'Open' }, ...state.reports] })
    },
    moderate: (id, action) => {
      if (account().role !== 'admin') throw new Error('Demo administrator required.')
      const r = state.reports.find(x => x.id === id && x.status === 'Open')
      if (!r) throw new Error('Report is no longer open.')
      emit({ ...state, reports: state.reports.map(x => x.id === id ? { ...x, status: action } : x),
        treasures: action === 'Removed' ? state.treasures.map(t => t.id === r.treasureId ? { ...t, hidden: true } : t) : state.treasures })
    },
    setCredit: credit => { account(); emit({ ...state, credit }) },
    reset: () => emit(initialState()),
  }
}
