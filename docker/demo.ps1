param([ValidateSet('start','check','stop','logs','build','routes')][string]$Action='start')
$ErrorActionPreference = 'Stop'
Push-Location (Split-Path $PSScriptRoot -Parent)
try {
    if (!(Test-Path docker/.env) -and $Action -notin @('start','build','routes')) { throw 'Run start first.' }
    node docker/init-demo.cjs
    if ($LASTEXITCODE -ne 0) { throw 'Could not prepare demo settings.' }
    $opts = @('compose','--env-file','docker/.env','-f','docker-compose.yml','-f','compose.beytepe.yml')
    switch ($Action) {
        'build' { docker @opts build web-demo }
        'routes' { docker @opts up -d osrm-prepare osrm-bike osrm-car osrm-foot }
        'stop' { docker @opts stop web-demo db-demo }
        'logs' { docker @opts logs --tail 40 web-demo }
        'start' {
            docker @opts up -d --build --wait --wait-timeout 180 web-demo
            if ($LASTEXITCODE -ne 0) { throw 'Startup failed. Check docker compose logs for web-demo and db-demo.' }
            Write-Host 'Open http://localhost:3001 | demo_supervisor | password in docker/.env (DIDE_DEMO_PASSWORD)'
        }
        'check' {
            $pw = (Get-Content docker/.env | Where-Object { $_ -match '^DIDE_DEMO_PASSWORD=' }) -replace '^DIDE_DEMO_PASSWORD=',''
            if (!$pw) { throw 'Missing demo password.' }
            $pw | docker @opts exec -T web-demo node check-demo.cjs
        }
    }
    if ($LASTEXITCODE -ne 0) { throw 'Docker operation failed.' }
} finally { Pop-Location }
