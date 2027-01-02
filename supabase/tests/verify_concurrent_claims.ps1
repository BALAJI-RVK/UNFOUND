<# Runs an isolated hosted concurrency check. Requires the linked Supabase CLI.
   Creates fictional records with random IDs and removes them in finally.
   No passwords, API keys or real accounts are used. #>
$ErrorActionPreference = 'Stop'
$project = 'zlscqmpfmkfrfjwqifsb'
$linked = (Get-Content -LiteralPath 'supabase/.temp/project-ref' -Raw).Trim()
if ($linked -ne $project) { throw 'Linked project does not match the approved development project.' }

$run = [guid]::NewGuid().ToString()
$university = [guid]::NewGuid().ToString()
$campus = [guid]::NewGuid().ToString()
$treasure = [guid]::NewGuid().ToString()
$owner = [guid]::NewGuid().ToString()
$finderA = [guid]::NewGuid().ToString()
$finderB = [guid]::NewGuid().ToString()
$code = [guid]::NewGuid().ToString('N').ToUpperInvariant()
$marker = "UNFOUND fictional concurrency $run"
$folder = Join-Path ([IO.Path]::GetTempPath()) "unfound-test-$run"
[IO.Directory]::CreateDirectory($folder) | Out-Null
$setup = Join-Path $folder 'setup.sql'
$first = Join-Path $folder 'first.sql'
$second = Join-Path $folder 'second.sql'
$ready = Join-Path $folder 'ready.sql'
$cleanup = Join-Path $folder 'cleanup.sql'
$jobs = @()

function Invoke-UnfoundSql([string]$File, [switch]$ReadOnly) {
    $ErrorActionPreference = 'Continue'
    $arguments = @('supabase','db','query',"--remote=$project",'--file',$File,'--output-format','json')
    if ($ReadOnly) { $arguments += '--read-only' } else { $arguments += '--yes' }
    $output = & npx.cmd @arguments 2>&1
    if ($LASTEXITCODE -ne 0) { throw 'Supabase SQL command failed. Inspect the project and test cleanup before retrying.' }
    return ($output -join "`n")
}

try {
    [IO.File]::WriteAllText($setup, @"
begin;
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
 ('$owner','$owner@example.invalid',now(),jsonb_build_object('unfound_test_run','$run')),
 ('$finderA','$finderA@example.invalid',now(),jsonb_build_object('unfound_test_run','$run')),
 ('$finderB','$finderB@example.invalid',now(),jsonb_build_object('unfound_test_run','$run'));
insert into public.universities(id,name) values ('$university','$marker');
insert into public.campuses(id,university_id,name) values ('$campus','$university','$marker');
insert into public.memberships(user_id,campus_id,status,verified_at) values
 ('$owner','$campus','verified',now()),('$finderA','$campus','verified',now()),('$finderB','$campus','verified',now());
insert into public.treasures(id,campus_id,creator_id,title,description,category,difficulty,
 placement_type,zone_center,zone_radius,expires_at)
 values ('$treasure','$campus','$owner','$marker','Fictional concurrency test','Letters','Easy',
 'outdoor',extensions.st_geogfromtext('SRID=4326;POINT(0 0)'),30,now()+interval '1 day');
insert into unfound_private.codes values ('$treasure',extensions.digest('$code','sha256'));
commit;
"@)
    [IO.File]::WriteAllText($first, @"
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','$finderA',true);
do `$$ begin
 if not (public.claim_treasure('$treasure','$code')->>'ok')::boolean then raise exception 'First claim failed'; end if;
 perform pg_advisory_xact_lock(47340001);
 perform pg_sleep(22);
end `$$;
commit;
"@)
    [IO.File]::WriteAllText($second, @"
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','$finderB',true);
do `$$ declare started timestamptz := clock_timestamp(); begin
 if not exists(select 1 from pg_locks where locktype='advisory' and objid=47340001 and granted) then
   raise exception 'First session did not hold the test lock'; end if;
 if (public.claim_treasure('$treasure','$code')->>'ok')::boolean then raise exception 'Duplicate claim accepted'; end if;
 if clock_timestamp()-started < interval '1 second' then raise exception 'Claims did not overlap'; end if;
end `$$;
commit;
"@)
    [IO.File]::WriteAllText($ready, "select exists(select 1 from pg_locks where locktype='advisory' and objid=47340001 and granted) as ready;")
    [IO.File]::WriteAllText($cleanup, @"
begin;
do `$$ begin
 if exists(select 1 from public.universities where id='$university' and name='$marker') then
   delete from public.claims where treasure_id='$treasure';
   delete from public.treasures where id='$treasure' and title='$marker';
   delete from public.memberships where campus_id='$campus';
   delete from public.campuses where id='$campus' and university_id='$university';
   delete from public.universities where id='$university' and name='$marker';
   delete from auth.users where id in ('$owner','$finderA','$finderB') and raw_user_meta_data->>'unfound_test_run'='$run';
 end if;
end `$$;
commit;
"@)
    Invoke-UnfoundSql $setup | Out-Null
    $jobs += Start-Job -ScriptBlock {
        param($File,$Project)
        $ErrorActionPreference = 'Continue'
        $output = & npx.cmd supabase db query "--remote=$Project" --file $File --output-format json --yes 2>&1
        [pscustomobject]@{ ExitCode=$LASTEXITCODE; Output=($output -join "`n") }
    } -ArgumentList $first,$project
    $locked = $false
    for ($i=0; $i -lt 4 -and -not $locked; $i++) {
        $locked = (Invoke-UnfoundSql $ready -ReadOnly) -match '"ready"\s*:\s*true'
    }
    if (-not $locked) { throw 'The first claim did not acquire its test lock.' }
    $jobs += Start-Job -ScriptBlock {
        param($File,$Project)
        $ErrorActionPreference = 'Continue'
        $output = & npx.cmd supabase db query "--remote=$Project" --file $File --output-format json --yes 2>&1
        [pscustomobject]@{ ExitCode=$LASTEXITCODE; Output=($output -join "`n") }
    } -ArgumentList $second,$project
    $jobs | Wait-Job | Out-Null
    foreach ($job in $jobs) {
        $result = Receive-Job $job
        if ($job.State -ne 'Completed' -or $result.ExitCode -ne 0) {
            $safe = [string]$result.Output
            $safe = $safe -replace '[0-9a-fA-F]{32,}', '[redacted]' -replace '[0-9a-fA-F]{8}-[0-9a-fA-F-]{27,}', '[redacted]' -replace '[^\s"\x27]+@[^\s"\x27]+', '[redacted]'
            Write-Output ($safe.Substring(0, [Math]::Min(1200, $safe.Length)))
            throw 'A concurrent claim check failed.'
        }
    }
    $check = Join-Path $folder 'check.sql'
    [IO.File]::WriteAllText($check, "select (select count(*) from public.claims where treasure_id='$treasure' and status='confirmed') = 1 and exists(select 1 from public.treasures where id='$treasure' and state='claimed') as passed;")
    if ((Invoke-UnfoundSql $check -ReadOnly) -notmatch '"passed"\s*:\s*true') {
        throw 'Unexpected final claim state.'
    }
    Write-Output 'Concurrent claims passed: one confirmed claim, one blocked duplicate.'
} finally {
    if ($jobs.Count -gt 0) { $jobs | Wait-Job | Out-Null; $jobs | Remove-Job -Force }
    if (Test-Path -LiteralPath $cleanup) { Invoke-UnfoundSql $cleanup | Out-Null }
    foreach ($file in [IO.Directory]::GetFiles($folder)) { [IO.File]::Delete($file) }
    [IO.Directory]::Delete($folder)
}
