import test from 'node:test'
import assert from 'node:assert/strict'
import { createDemoService, defaultPlace } from '../src/demo/store.ts'

function draft() {
  return { title: 'Courtyard letter', category: 'Letters', story: 'A handwritten letter for the next reader.',
    clues: ['Look beside the public steps.'], difficulty: 'Easy', anonymous: true,
    image: '/artworks/zine.jpg', place: defaultPlace(), expires: Date.now() + 86400000 }
}
test('publish, switch student, claim and archive without duplicate claims', () => {
  const service = createDemoService(), t = service.publish(draft())
  assert.equal(service.getSnapshot().treasures[0].id, t.id)
  assert.throws(() => service.claim(t.id, t.code, ''), /own treasure/)
  service.signIn('maya')
  assert.throws(() => service.claim(t.id, 'wrong', ''), /Code/)
  service.claim(t.id, t.code, '')
  assert.equal(service.getSnapshot().treasures.find(x => x.id === t.id).status, 'Claimed')
  assert.ok(service.getSnapshot().claims.some(c => c.treasureId === t.id && c.finderId === 'maya'))
  assert.throws(() => service.claim(t.id, t.code, ''), /no longer/)
})
test('validation, ownership and active limit', () => {
  const service = createDemoService()
  assert.throws(() => service.publish({ ...draft(), title: '' }), /title/)
  const t = service.publish(draft())
  service.publish(draft())
  assert.throws(() => service.publish(draft()), /three/)
  service.setStatus(t.id, 'Missing')
  service.signIn('maya')
  assert.throws(() => service.update(t.id, { title: 'Changed' }), /Only your active/)
})
test('reports require an administrator to resolve and removal hides the listing', () => {
  const service = createDemoService()
  service.report('terracotta', 'Safety concern', 'Check the placement.')
  const report = service.getSnapshot().reports[0]
  assert.throws(() => service.moderate(report.id, 'Removed'), /administrator/)
  assert.throws(() => service.report('terracotta', 'Safety concern', ''), /already/)
  service.signIn('admin'); service.moderate(report.id, 'Removed')
  assert.equal(service.getSnapshot().treasures.find(t => t.id === 'terracotta').hidden, true)
  service.signOut()
  assert.throws(() => service.publish(draft()), /demo account/)
})
