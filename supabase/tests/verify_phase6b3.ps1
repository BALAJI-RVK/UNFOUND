<# Transaction-scoped fictional tests against the approved development project. #>
$ErrorActionPreference = 'Stop'
$project = 'zlscqmpfmkfrfjwqifsb'
if ((Get-Content -LiteralPath 'supabase/.temp/project-ref' -Raw).Trim() -ne $project) {
  throw 'Linked project does not match the approved development project.'
}
& node node_modules/supabase/dist/supabase.js db query "--remote=$project" --file supabase/tests/phase6b3.sql --yes
exit $LASTEXITCODE
