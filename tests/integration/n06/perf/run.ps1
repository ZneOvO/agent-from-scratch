param([string]$Label='baseline',[string]$Sample='small',[string]$Mode='minimal')
$env:PATH='C:\Users\23985\Documents\Codex\2026-10-11\new-chat\work\toolchain\node_modules\.bin;' + $env:PATH
$taskRoot=(Get-Location).Path
$taskPerfRoot=if($env:N06_PERF_ROOT){$env:N06_PERF_ROOT}else{'docs/work-products/real-player-remediation-2026-10-11/n06/perf'}
$taskOut=Join-Path $taskRoot "$taskPerfRoot/$Label"
New-Item -ItemType Directory -Force $taskOut | Out-Null
$taskSpec=Join-Path $taskOut "$Sample-$Mode-isolation.json"
$taskNode=(Get-Command node).Source
$taskConfig=@{desktop="codex-real-player-n06-$Label-$Sample";cwd=$taskRoot;command=@($taskNode,(Join-Path $taskRoot 'tests/integration/n06/perf/measure.mjs'),$Label,$Sample,$Mode);log=(Join-Path $taskOut "$Sample-$Mode.log");timeout_seconds=30}
$taskConfig | ConvertTo-Json -Depth 5 | Set-Content -Encoding utf8 $taskSpec
& 'C:/Users/23985/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe' tests/integration/n06/perf/isolated_desktop.py $taskSpec
exit $LASTEXITCODE
