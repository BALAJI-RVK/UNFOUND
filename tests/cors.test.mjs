import test from 'node:test'
import assert from 'node:assert/strict'
import { allowedOrigins } from '../supabase/functions/_shared/cors.ts'

test('origin configuration replaces development defaults with exact origins', () => {
  const defaults = ['http://localhost:5173']
  assert.deepEqual([...allowedOrigins(undefined, defaults)], defaults)
  const origins = allowedOrigins('https://beta.example.org, https://other.example.org', defaults)
  assert.equal(origins.has('https://beta.example.org'), true)
  assert.equal(origins.has('http://localhost:5173'), false)
  assert.equal(origins.has('https://beta.example.org.evil.test'), false)
})

test('invalid origin configuration fails closed', () => {
  for (const value of ['', '*', 'https://*.example.org', 'http://example.org', 'https://example.org/',
    'https://example.org/path', 'https://user@example.org', 'https://example.org,']) {
    assert.throws(() => allowedOrigins(value, ['http://localhost:5173']))
  }
})
