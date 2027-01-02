// Operator-only. No public API or automatic enrollment. Dry-run is the default.
/* global process, console */
import { readFile, stat, mkdtemp, writeFile, unlink, rmdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { parseDirectoryCsv } from './student-directory-csv.mjs'

const args = process.argv.slice(2)
const arg = name => { const i = args.indexOf('--' + name); return i < 0 ? '' : args[i + 1] ?? '' }
const file = arg('file'), campus = arg('campus'), source = arg('source'), batch = arg('batch')
const observed = arg('observed'), until = arg('valid-until'), execute = args.includes('--execute-authorized')
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
if (!file || !uuid.test(campus) || !/^[a-zA-Z0-9 _.-]{2,80}$/.test(source) || !/^[a-zA-Z0-9 _.-]{2,40}$/.test(batch) ||
  !Number.isFinite(Date.parse(observed)) || !Number.isFinite(Date.parse(until)) || Date.parse(until) <= Date.parse(observed))
  throw new Error('Provide --file, --campus, --source, --batch, --observed and --valid-until.')
if ((await stat(file)).size > 5_000_000) throw new Error('Input exceeds 5 MB.')
const rows = parseDirectoryCsv(await readFile(file, 'utf8'))
if (!execute) { console.log('Validated ' + rows.length + ' records locally. No data imported.'); process.exit(0) }
const ref = 'zlscqmpfmkfrfjwqifsb'
if ((await readFile('supabase/.temp/project-ref', 'utf8')).trim() !== ref) throw new Error('Project mismatch.')
if (Date.parse(observed) > Date.now() || Date.parse(until) <= Date.now()) throw new Error('Use a current, authorized dataset.')
const quote = x => x === null ? 'null' : "'" + String(x).replaceAll("'", "''") + "'"
const values = rows.map(r => '(' + [r.student_id, r.full_name, r.department].map(quote).join(',') + ')').join(',\n')
const sql = `begin;
  create temporary table directory_input(student_id text primary key, full_name text not null, department text) on commit drop;
  insert into directory_input values ${values};
  do $$ begin
    if not exists(select 1 from public.campuses where id=${quote(campus)} and not is_test_fixture)
      then raise exception 'Campus unavailable'; end if;
    if exists(select 1 from directory_input i join unfound_private.student_directory_entries e
      on e.campus_id=${quote(campus)} and e.student_id=i.student_id
      where lower(btrim(e.full_name))<>lower(btrim(i.full_name)))
      then raise exception 'Conflicting records require review'; end if;
    if exists(select 1 from unfound_private.student_directory_batches b where b.campus_id=${quote(campus)}
      and b.source=${quote(source)} and b.academic_batch=${quote(batch)}
      and (b.observed_at<>${quote(observed)}::timestamptz or b.verified_until<>${quote(until)}::timestamptz))
      then raise exception 'Batch metadata conflict'; end if;
  end $$;
  insert into unfound_private.student_directory_batches(campus_id,source,academic_batch,observed_at,verified_until)
    values(${[campus,source,batch,observed,until].map(quote).join(',')}) on conflict do nothing;
  insert into unfound_private.student_directory_entries(campus_id,student_id,full_name,department,batch_id)
    select ${quote(campus)},i.student_id,i.full_name,i.department,b.id from directory_input i
      join unfound_private.student_directory_batches b on b.campus_id=${quote(campus)}
        and b.source=${quote(source)} and b.academic_batch=${quote(batch)}
    on conflict(campus_id,student_id) do update set department=excluded.department,batch_id=excluded.batch_id
      where (select observed_at from unfound_private.student_directory_batches where id=excluded.batch_id)
        >= (select observed_at from unfound_private.student_directory_batches where id=student_directory_entries.batch_id);
  commit;`
const dir = await mkdtemp(join(tmpdir(), 'unfound-directory-')), sqlFile = join(dir, 'import.sql')
try {
  await writeFile(sqlFile, sql, { mode: 0o600 })
  await promisify(execFile)(process.execPath, [resolve('node_modules/supabase/dist/supabase.js'), 'db', 'query',
    '--remote=' + ref, '--file', sqlFile, '--yes'], { maxBuffer: 1_000_000 })
  console.log('Imported ' + rows.length + ' authorized records. Review access and retention separately.')
} catch { throw new Error('Import failed. Review conflicts and project access without logging records.') }
finally { await unlink(sqlFile).catch(() => {}); await rmdir(dir).catch(() => {}) }
