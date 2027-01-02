import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeDiscoveryCode, validDiscoveryCode } from '../src/features/discovery/code.ts'
import { treasureStatusLabel } from '../src/features/discovery/status.ts'

test('discovery codes accept paper grouping and reject malformed input', () => {
  const code = '0123456789abcdef'.repeat(2)
  assert.equal(normalizeDiscoveryCode('01234567 - 89abcdef\n01234567 89abcdef'), code.toUpperCase())
  assert.equal(validDiscoveryCode(code), true)
  for (const invalid of ['', code.slice(1), code + '0', 'Z'.repeat(32)]) {
    assert.equal(validDiscoveryCode(invalid), false)
  }
})

test('lifecycle labels distinguish pending, confirmed and unavailable listings', () => {
  const item = { status: 'Active', expires: 2000 }
  assert.equal(treasureStatusLabel(item, 1000), 'Available')
  assert.equal(treasureStatusLabel({ ...item, pendingDiscovery: true }, 1000), 'Discovery awaiting confirmation')
  assert.equal(treasureStatusLabel({ ...item, status: 'Claimed' }, 1000), 'Discovered')
  assert.equal(treasureStatusLabel({ ...item, status: 'Missing' }, 1000), 'Missing')
  assert.equal(treasureStatusLabel(item, 2000), 'Expired')
  assert.equal(treasureStatusLabel({ ...item, hidden: true }, 1000), 'Removed')
})
