<# Run from the repository root with authorization for the approved dev project.
   Keys stay in the child process environment and are never written to disk. #>
$ErrorActionPreference = 'Stop'
$project = 'zlscqmpfmkfrfjwqifsb'
if ((Get-Content -LiteralPath 'supabase/.temp/project-ref' -Raw).Trim() -ne $project) {
    throw 'Linked project does not match the approved development project.'
}
try {
    $output = & npx.cmd supabase projects api-keys "--remote=$project" --reveal --output-format json 2>&1
    if ($LASTEXITCODE -ne 0) { throw 'Could not retrieve project keys.' }
    $line = $output | ForEach-Object { $_.ToString() } | Where-Object { $_.TrimStart().StartsWith('{') } | Select-Object -Last 1
    $keys = ($line | ConvertFrom-Json).keys
    $env:UNFOUND_TEST_PUBLISHABLE = ($keys | Where-Object type -eq 'publishable' | Select-Object -First 1).api_key
    $env:UNFOUND_TEST_SECRET = ($keys | Where-Object type -eq 'secret' | Select-Object -First 1).api_key
    if (-not $env:UNFOUND_TEST_PUBLISHABLE -or -not $env:UNFOUND_TEST_SECRET.StartsWith('sb_secret_')) {
        throw 'Required project keys are unavailable.'
    }
    & node --experimental-strip-types supabase/tests/phase4b-hosted.mjs
    $code = $LASTEXITCODE
} finally {
    Remove-Item Env:UNFOUND_TEST_PUBLISHABLE -ErrorAction SilentlyContinue
    Remove-Item Env:UNFOUND_TEST_SECRET -ErrorAction SilentlyContinue
    $output = $null
    $keys = $null
    $line = $null
}
exit $code
