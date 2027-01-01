# Run Apache JMeter load test via Docker (no local JMeter install needed)
# Usage: .\performance\run_jmeter.ps1 -Scenario cached -Users 50 -Loops 10
param(
  [string]$Scenario = "cached",
  [string]$TargetHost = "host.docker.internal",
  [int]$Port = 3000,
  [string]$Protocol = "http",
  [int]$Users = 50,
  [int]$RampUp = 10,
  [int]$Loops = 10
)

$perfDir = (Resolve-Path "$PSScriptRoot").Path
$jtlFile = "results_$Scenario.jtl"
$reportDir = "report_$Scenario"

if (Test-Path "$perfDir\$jtlFile") { Remove-Item "$perfDir\$jtlFile" -Force }
if (Test-Path "$perfDir\$reportDir") { Remove-Item "$perfDir\$reportDir" -Recurse -Force }

Write-Host "[JMeter] Running scenario '$Scenario' ($Users users, $Loops loops -> $($Users * $Loops * 5) requests)..." -ForegroundColor Cyan

docker run --rm `
  --add-host=host.docker.internal:host-gateway `
  -v "${perfDir}:/perf" `
  justb4/jmeter:5.5 `
  -n -t /perf/dide_load_test.jmx `
  "-JHOST=$TargetHost" "-JPORT=$Port" "-JPROTOCOL=$Protocol" `
  "-JUSERS=$Users" "-JRAMP_UP=$RampUp" "-JLOOPS=$Loops" `
  -l "/perf/$jtlFile" `
  -e -o "/perf/$reportDir"

if ($LASTEXITCODE -eq 0) {
  Write-Host "[JMeter] Done! HTML Report: $perfDir\$reportDir\index.html" -ForegroundColor Green
} else {
  Write-Error "[JMeter] Test failed with exit code $LASTEXITCODE"
}
