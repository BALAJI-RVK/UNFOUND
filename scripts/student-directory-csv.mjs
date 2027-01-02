// Deliberately accepts only the minimum approved columns.
export function parseDirectoryCsv(text) {
  text = text.replace(/^\uFEFF/, '')
  const rows = []; let row = [], field = '', quoted = false, closed = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++ }
      else if (c === '"') { quoted = false; closed = true }
      else field += c
    } else if (c === '"' && !field && !closed) quoted = true
    else if (c === ',' || c === '\n' || c === '\r') {
      row.push(field); field = ''; closed = false
      if (c !== ',') { if (c === '\r' && text[i + 1] === '\n') i++; rows.push(row); row = [] }
    } else {
      if (closed || c === '"') throw new Error('Malformed CSV.')
      field += c
    }
  }
  if (quoted) throw new Error('Malformed CSV.')
  if (field || row.length || closed) { row.push(field); rows.push(row) }
  const header = rows.shift()?.map(s => s.trim().toLowerCase()) ?? []
  if (header.join(',') !== 'student_id,full_name' && header.join(',') !== 'student_id,full_name,department')
    throw new Error('Use only student_id,full_name and optional department columns.')
  if (!rows.length || rows.length > 10000) throw new Error('Use between 1 and 10000 records.')
  const seen = new Set()
  return rows.map(values => {
    if (values.length !== header.length) throw new Error('Invalid column count.')
    const [rawId, rawName, rawDepartment] = values
    const student_id = rawId.trim().toUpperCase(), full_name = rawName.trim(), department = rawDepartment?.trim() || null
    if (!/^[A-Z0-9][A-Z0-9._/-]{2,39}$/.test(student_id) || full_name.length < 2 || full_name.length > 80 ||
      /\p{Cc}/u.test(full_name) || department && (department.length > 80 || /\p{Cc}/u.test(department)))
      throw new Error('Invalid record.')
    if (seen.has(student_id)) throw new Error('Duplicate student ID in input.')
    seen.add(student_id)
    return { student_id, full_name, department }
  })
}
