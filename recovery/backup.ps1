# Windows PowerShell. Install a reviewed copy outside the checkout before scheduling.
param([switch]$Configure, [switch]$VerifyOnly, [string]$Archive, [switch]$RestoreLocal)
$ErrorActionPreference = 'Stop'
$root = 'D:\BlueSignal-Recovery'
$env:TEMP = $env:TMP = $root
$bin = 'C:\Program Files\PostgreSQL\18\bin'
$key = Join-Path $root 'connection.dpapi'
if ((Get-Item -LiteralPath $root).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Unexpected link' }
Add-Type -AssemblyName System.Security
if ($Configure) {
    if (Test-Path $key) { throw 'Connection already configured' }
    $secret = Read-Host 'Direct BlueSignal database URI' -AsSecureString
    $secret | ConvertFrom-SecureString | Set-Content -Encoding ascii -LiteralPath $key
    return
}
function Read-BlueArchive([string]$file) {
    $data = [Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($file),$null,'CurrentUser')
    if ([Text.Encoding]::ASCII.GetString($data,0,5) -ne 'PGDMP') { throw 'Invalid archive' }
    return ,$data
}
function Invoke-BlueRestore([byte[]]$data, [string]$options) {
    $p = New-Object Diagnostics.Process
    $p.StartInfo.FileName = "$bin\pg_restore.exe"
    $p.StartInfo.Arguments = "--exit-on-error --no-owner --no-acl $options"
    $p.StartInfo.UseShellExecute = $false
    $p.StartInfo.RedirectStandardInput = $true
    $p.StartInfo.RedirectStandardOutput = $true
    $p.StartInfo.CreateNoWindow = $true
    $null = $p.Start()
    $reader = $p.StandardOutput.BaseStream.CopyToAsync([IO.Stream]::Null)
    try { $p.StandardInput.BaseStream.Write($data,0,$data.Length) }
    finally { $p.StandardInput.Close() }
    $p.WaitForExit()
    $reader.Wait()
    if ($p.ExitCode) { throw 'Restore validation failed' }
}
foreach ($item in Get-ChildItem Env:PG*) { Remove-Item -LiteralPath "Env:$($item.Name)" }
$env:PGCONNECT_TIMEOUT = '30'
if ($VerifyOnly -or $RestoreLocal) {
    if (!$Archive) { throw 'Specify an encrypted archive' }
    $data = Read-BlueArchive $Archive
    Invoke-BlueRestore $data '--file=-'
    if ($RestoreLocal) {
        $name = 'bs_restore_' + [guid]::NewGuid().ToString('N')
        $env:PGHOST = '127.0.0.1'
        $env:PGPORT = '5432'
        $env:PGUSER = 'postgres'
        & "$bin\createdb.exe" --template=template0 $name
        if ($LASTEXITCODE) { throw 'Could not create isolated database' }
        Invoke-BlueRestore $data "--single-transaction --dbname=$name"
        Write-Output "Restored to loopback database $name"
    }
    Write-Output 'Archive authenticated and decoded'
    return
}
$stamp = [DateTime]::UtcNow.ToString('yyyyMMddTHHmmssZ')
$target = "$root\blue-$stamp.dump.dpapi"
try {
    $secure = Get-Content -LiteralPath $key | ConvertTo-SecureString
    $uri = [uri]([Net.NetworkCredential]::new('', $secure).Password)
    if ($uri.Scheme -ne 'postgresql' -or $uri.AbsolutePath -ne '/bluesignal' -or
        !$uri.Host.EndsWith('.neon.tech') -or $uri.Host.Contains('-pooler')) { throw 'Expected direct Neon bluesignal endpoint' }
    $login = $uri.UserInfo.Split(':',2)
    $p = New-Object Diagnostics.Process
    $p.StartInfo.FileName = "$bin\pg_dump.exe"
    $p.StartInfo.Arguments = '--format=custom --no-owner --no-acl --no-password --lock-wait-timeout=15000 --dbname=bluesignal'
    $p.StartInfo.UseShellExecute = $false
    $p.StartInfo.CreateNoWindow = $true
    $p.StartInfo.RedirectStandardOutput = $true
    $vars = $p.StartInfo.EnvironmentVariables
    $vars['PGHOST'] = $uri.Host
    $vars['PGUSER'] = [uri]::UnescapeDataString($login[0])
    $vars['PGPASSWORD'] = [uri]::UnescapeDataString($login[1])
    $vars['PGSSLMODE'] = 'verify-full'
    $vars['PGSSLROOTCERT'] = "$root\roots.pem"
    $vars['PGOPTIONS'] = '-c default_transaction_read_only=on'
    $null = $p.Start()
    $memory = New-Object IO.MemoryStream
    $chunk = New-Object byte[] 65536
    while (($n=$p.StandardOutput.BaseStream.Read($chunk,0,$chunk.Length)) -gt 0) {
        if ($memory.Length+$n -gt 128MB) { $p.Kill(); throw 'Compressed backup exceeds memory budget' }
        $memory.Write($chunk,0,$n)
    }
    $p.WaitForExit()
    if ($p.ExitCode -or $memory.Length -lt 100) { throw 'Dump failed' }
    $cipher = [Security.Cryptography.ProtectedData]::Protect($memory.ToArray(),$null,'CurrentUser')
    [IO.File]::WriteAllBytes("$target.partial",$cipher)
    Invoke-BlueRestore (Read-BlueArchive "$target.partial") '--file=-'
    [IO.File]::Move("$target.partial",$target)
    "$stamp OK $($cipher.Length) bytes" | Add-Content "$root\history.log"
    Get-ChildItem -LiteralPath $root -File | Where-Object {
        $_.Name -match '^blue-\d{8}T\d{6}Z\.dump\.dpapi$' -and !$_.LinkType
    } | Sort-Object Name -Descending | Select-Object -Skip 14 | ForEach-Object {
        Remove-Item -LiteralPath $_.FullName
    }
    Write-Output "Verified $stamp ($($cipher.Length) bytes)"
} catch {
    "$stamp FAILED" | Add-Content "$root\history.log"
    throw
}
