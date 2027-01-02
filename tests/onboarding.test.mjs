import test from 'node:test'
import assert from 'node:assert/strict'
import { accessFieldsSchema } from '../src/services/onboarding-model.ts'
import { featureFlags } from '../src/config/features.ts'

test('university Microsoft authentication remains disabled until approved', () => {
  assert.equal(featureFlags.universityMicrosoftAuth, false)
})

test('access fields normalize identifiers without assuming an email domain', () => {
  const result = accessFieldsSchema.parse({ name: '  Fictional Student  ', email: 'student@example.invalid', student: ' ab-123 ' })
  assert.deepEqual(result, { name: 'Fictional Student', email: 'student@example.invalid', student: 'AB-123' })
})

test('access fields reject malformed or oversized input', () => {
  const valid = { name: 'Fictional Student', email: 'student@example.invalid', student: 'TEST-123' }
  for (const changes of [{ name: 'A' }, { name: 'Bad\nName' }, { email: 'invalid' },
    { student: 'AB' }, { student: '<script>' }, { student: 'A'.repeat(41) }]) {
    assert.equal(accessFieldsSchema.safeParse({ ...valid, ...changes }).success, false)
  }
})
