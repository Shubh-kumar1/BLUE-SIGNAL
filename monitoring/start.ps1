# Local Windows session. Keep credentials, logs and time series outside the checkout.
param([switch]$StartOnly)
$ErrorActionPreference = 'Stop'
$root = 'D:\BlueSignal-Monitor'
$env:TEMP = $env:TMP = $root
$env:USERPROFILE = $env:HOME = $root
$env:LOCALAPPDATA = $env:APPDATA = $root
$env:BLUE_DASHBOARDS = "$root\dashboards"
New-Item -ItemType Directory -Force $env:BLUE_DASHBOARDS | Out-Null
Copy-Item "$PSScriptRoot\dashboard.json" $env:BLUE_DASHBOARDS
Copy-Item "$PSScriptRoot\prometheus.yml" $root
if (!(Test-Path "$root\scrape.token")) { throw 'Missing private scrape.token' }
if (!(Test-Path "$root\targets.json")) { Set-Content "$root\targets.json" '[]' -Encoding ascii }
if (!(Test-Path "$root\grafana.password")) {
    $bytes = New-Object byte[] 32
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    Set-Content "$root\grafana.password" ([Convert]::ToBase64String($bytes)) -Encoding ascii -NoNewline
}
$env:GF_SECURITY_ADMIN_PASSWORD = Get-Content "$root\grafana.password" -Raw
$env:GF_SERVER_HTTP_ADDR = '127.0.0.1'
$env:GF_SERVER_HTTP_PORT = '13000'
$env:GF_PATHS_PROVISIONING = "$PSScriptRoot\provisioning"
$env:GF_ANALYTICS_REPORTING_ENABLED = 'false'
$env:GF_ANALYTICS_CHECK_FOR_UPDATES = 'false'
$env:GF_ANALYTICS_CHECK_FOR_PLUGIN_UPDATES = 'false'
$env:GF_PLUGINS_PREINSTALL_DISABLED = 'true'
$env:GF_USERS_ALLOW_SIGN_UP = 'false'
$env:GF_AUTH_ANONYMOUS_ENABLED = 'false'
$env:GF_SECURITY_DISABLE_GRAVATAR = 'true'
$env:GF_LOG_MODE = 'file'
function Start-BlueLocal($name, $exe, $folder, $arguments) {
    if (Get-Process -Name $name -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $exe }) { return }
    Start-Process -FilePath $exe -WorkingDirectory $folder -ArgumentList $arguments -WindowStyle Hidden -RedirectStandardError "$root\$name.err" -RedirectStandardOutput "$root\$name.out"
}
Start-BlueLocal grafana "$root\grafana\bin\grafana.exe" "$root\grafana" 'server'
Remove-Item Env:GF_SECURITY_ADMIN_PASSWORD
Start-BlueLocal prometheus "$root\prometheus\prometheus.exe" $root '--config.file=prometheus.yml --web.listen-address=127.0.0.1:19090 --storage.tsdb.path=series --storage.tsdb.retention.time=3d --storage.tsdb.retention.size=256MB'
if (!$StartOnly) {
    # A bounded window avoids keeping a sleeping free service awake around the clock.
    $targets = "$root\targets.json"
    $window = [guid]::NewGuid().ToString()
    Set-Content "$root\window" $window -Encoding ascii
    Set-Content $targets '[{"targets":["bluesignal-postgres-api.onrender.com"]}]' -Encoding ascii
    Start-Process -WindowStyle Hidden -WorkingDirectory $root -FilePath "$(Get-Process -Id $PID | Select-Object -ExpandProperty Path)" -ArgumentList "-NoProfile -Command Start-Sleep -Seconds 600; if ((Get-Content '$root\window') -eq '$window') { Set-Content '$targets' '[]' -Encoding ascii }"
}
Write-Output 'http://127.0.0.1:13000/d/bluesignal'
