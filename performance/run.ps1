param([int]$EventId=2)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
$env:JAVA_HOME=if(Test-Path 'C:\Program Files\esa-snap\jre\bin\java.exe'){'C:\Program Files\esa-snap\jre'}else{$env:JAVA_HOME}
if(!$env:JAVA_HOME){throw 'Set JAVA_HOME to Java 17 or later.'}
$java=Join-Path $env:JAVA_HOME 'bin\java.exe'
$cache=Join-Path $env:LOCALAPPDATA 'DiDE-Tools'
New-Item -ItemType Directory -Force -Path $cache | Out-Null
$jar=Join-Path $cache 'apache-jmeter-5.6.3\bin\ApacheJMeter.jar'
if(!(Test-Path $jar)){
  [Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12
  $name='apache-jmeter-5.6.3.zip'
  $zip=Join-Path $cache $name
  $ProgressPreference='SilentlyContinue'
  $done=$false
  foreach($source in @('https://dlcdn.apache.org/jmeter/binaries/','https://archive.apache.org/dist/jmeter/binaries/')){
    try{
      $hashUrl=if($source.Contains('dlcdn')){"https://downloads.apache.org/jmeter/binaries/$name.sha512"}else{"$source$name.sha512"}
      $hash=(Invoke-WebRequest -UseBasicParsing -Uri $hashUrl -TimeoutSec 30).Content
      if($hash -is [byte[]]){$hash=[Text.Encoding]::ASCII.GetString($hash)}
      $expected=[regex]::Match($hash,'(?i)[a-f0-9]{128}').Value
      if(!$expected){throw 'Apache SHA-512 missing'}
      Invoke-WebRequest -UseBasicParsing -Uri "$source$name" -OutFile $zip -TimeoutSec 300
      if((Get-FileHash -Algorithm SHA512 -LiteralPath $zip).Hash -ne $expected){throw 'Checksum mismatch'}
      $done=$true
      break
    }catch{Write-Warning $_.Exception.Message}
  }
  if(!$done){throw 'No verified Apache JMeter download available.'}
  Expand-Archive -LiteralPath $zip -DestinationPath $cache -Force
}
$probe=Invoke-RestMethod "http://127.0.0.1:33061/api/event/$EventId/recurrence" -TimeoutSec 10
if($probe.radius -ne 100){throw 'Select an active public event in the local demo.'}
$stamp=Get-Date -Format 'yyyyMMdd-HHmmss'
$out=Join-Path $cache "results-$stamp"
New-Item -ItemType Directory -Path $out |Out-Null
$rows=@()
foreach ($users in @(1,5,10)){
  $jtl=Join-Path $out "$users.jtl"
  $report=Join-Path $out "$users-users"
  & $java '-Xms128m' '-Xmx512m' -jar $jar -n -t "$PSScriptRoot\DiDE.jmx" "-JeventId=$EventId" "-Jusers=$users" '-Jloops=10' -l $jtl -j "$out\$users.log" -e -o $report
  if($LASTEXITCODE -ne 0 -or !(Test-Path "$report\statistics.json")){throw "Check $out\$users.log"}
  $stats=Get-Content "$report\statistics.json" -Raw | ConvertFrom-Json
  if($stats.Total.sampleCount -ne 30*$users){throw 'Unexpected sample count'}
  foreach($key in @('01 Map','02 Events','03 Recurrence','Total')){
    $r=$stats.$key
    if(!$r){throw "Missing sampler $key"}
    $rows+=[pscustomobject]@{users=$users;label=$key;samples=$r.sampleCount;errors=$r.errorCount;mean_ms=[math]::Round($r.meanResTime,2);p95_ms=[math]::Round($r.pct2ResTime,2);requests_s=[math]::Round($r.throughput,2)}
  }
}
$rows|Format-Table -AutoSize
$rows|Export-Csv -Path "$out\results.csv" -NoTypeInformation -Encoding UTF8
if(($rows | Where-Object { $_.errors -gt 0 })){throw "Failed samples. Check $out"}
Write-Output "JMeter reports: $out"
Start-Process -FilePath "$out\10-users\index.html" -WindowStyle Hidden

