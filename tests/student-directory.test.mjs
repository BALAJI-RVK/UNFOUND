import test from 'node:test'
import assert from 'node:assert/strict'
import { parseDirectoryCsv } from '../scripts/student-directory-csv.mjs'

test('minimal fictional directory CSV normalizes IDs and quoted names', () => {
  assert.deepEqual(parseDirectoryCsv('student_id,full_name,department\r\ntest-101,"Example, Student",Art\r\n'),
    [{ student_id: 'TEST-101', full_name: 'Example, Student', department: 'Art' }])
})
test('rejects duplicate IDs, extra metadata and malformed records', () => {
  for (const csv of [
    'student_id,full_name\nTEST-1,Example One\ntest-1,Example Two',
    'student_id,full_name,token\nTEST-1,Example One,123',
    'student_id,full_name\nTEST-1,"Unclosed',
    'student_id,full_name\n!,Example One',
  ]) assert.throws(() => parseDirectoryCsv(csv))
})
