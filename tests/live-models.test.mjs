import test from 'node:test'
import assert from 'node:assert/strict'
import { accessSchema, cardToTreasure, draftSchema, parseCards, statsSchema } from '../src/services/live/models.ts'

const card = {
  id: '11111111-1111-4111-8111-111111111111', title: 'Fictional letter', description: 'A fictional letter.',
  category: 'Letters', difficulty: 'Easy', state: 'active', expires_at: '2030-01-01T00:00:00Z',
  placement_type: 'outdoor', zone_lon: 80, zone_lat: 16, radius: 30, building_id: null, floor_id: null,
  photo_id: null, creator_name: null, is_owner: false, clues: ['Look near a public path.'],
}
test('public cards discard unexpected private fields and preserve anonymity', () => {
  const [parsed] = parseCards([{ ...card, exact_point: [80.1, 16.1], discovery_code: 'secret' }])
  assert.equal('exact_point' in parsed, false)
  assert.equal('discovery_code' in parsed, false)
  const view = cardToTreasure(parsed, 'fictional-user', { buildings: [], floors: [] })
  assert.equal(view.anonymous, true)
  assert.equal(view.creatorId, '')
  assert.equal(view.code, '')
  assert.deepEqual(view.place.center, [80, 16])
})
test('indoor cards resolve approved building and floor labels', () => {
  const [parsed] = parseCards([{ ...card, placement_type: 'indoor', zone_lon: null, zone_lat: null,
    radius: null, building_id: 'b', floor_id: 'f', is_owner: true, state: 'missing' }])
  const view = cardToTreasure(parsed, 'fictional-user', {
    buildings: [{ id: 'b', name: 'Fictional building' }], floors: [{ id: 'f', building_id: 'b', label: 'Ground' }],
  })
  assert.equal(view.place.building, 'Fictional building')
  assert.equal(view.place.floor, 'Ground')
  assert.equal(view.creatorId, 'fictional-user')
  assert.equal(view.status, 'Missing')
})
test('invalid server data and invalid drafts fail closed', () => {
  assert.throws(() => parseCards([{ ...card, category: 'unknown' }]))
  assert.throws(() => accessSchema.parse({ member: true }))
  assert.throws(() => statsSchema.parse({ created: -1, discovered: 0 }))
  const draft = { title: 'Letter', story: 'A fictional letter.', clues: ['Look here.'],
    category: 'Letters', difficulty: 'Easy', expires: Date.now() + 86400000 }
  assert.equal(draftSchema.safeParse(draft).success, true)
  assert.equal(draftSchema.safeParse({ ...draft, expires: 0 }).success, false)
  assert.equal(draftSchema.safeParse({ ...draft, clues: [] }).success, false)
})
