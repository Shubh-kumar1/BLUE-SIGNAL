# Phase 15 disaster recovery

Windows Task Scheduler runs BlueSignal-Private-Backup daily at 19:00 local with two retries 20 minutes apart. Keep the computer connected, D: accessible and the configuring user signed in. Check D:\BlueSignal-Recovery\history.log daily. Investigate FAILED or no OK within 26 hours. Check Task Scheduler, connectivity, free space, permissions, certificate expiry and Neon usage. Run the task manually after repairs and verify a new OK. No external alert service is provisioned.

## Installation

Use Windows PowerShell with the existing PostgreSQL 18 client at the path in backup.ps1. Create D:\BlueSignal-Recovery on private NTFS outside sync and Git. Restrict inherited permissions so only the current user and SYSTEM have access. Install a trusted CA bundle as roots.pem and copy reviewed backup.ps1 there. Repeat the copy after reviewing updates. From the repo root run

```powershell
powershell.exe -NoProfile -File D:\BlueSignal-Recovery\backup.ps1 -Configure
.\recovery\install.ps1
```

Enter the direct Neon postgresql URI for bluesignal at the masked prompt. Use minimal privileges allowing complete dumps. For rotation disable the task, securely retire connection.dpapi, configure again and re-enable and test the task. Never upload credentials, dumps or restored rows. Treat archives as sensitive even when encrypted.

Each successful dump must pass TLS hostname verification, Windows current-user DPAPI encryption, decryption and pg_restore decoding before publication. Retain 14 successes. The 128 MiB compressed size limit requires review as data grows. This protects against database loss while the Windows profile and disk survive. The hosted workflow adds independent encrypted copies. Store a separate offline copy of the age key for machine loss. Daily cadence gives no guaranteed recovery point or recovery time.

## Recovery exercise

GitHub quality CI runs recovery/drill.sh with synthetic records in disposable PostgreSQL 17 databases, separately for pgvector and PostGIS. It also runs weekly on Sunday at 03:17 UTC. No production secrets are used there.

For an authorized private drill select a known good archive from before the incident. First run

```powershell
powershell.exe -NoProfile -File D:\BlueSignal-Recovery\backup.ps1 -VerifyOnly -Archive $archive
```

Set $archive to the absolute encrypted file path. For a full restore replace -VerifyOnly with -RestoreLocal only after provisioning an isolated PostgreSQL 18 instance on loopback port 5432 with D: storage, local postgres login and both vector and PostGIS available. Disable outbound traffic, notifications and job consumers. The script creates a unique database from template0 and restores transactionally. Inspect failures before removing any disposable database.

Compare migrations, counts, photo bytes, foreign keys, reviews, AI jobs and spatial and vector queries with expected data. Recreate and verify roles and grants separately. External assets and deployment secrets need separate recovery. Record archive age, elapsed time and gaps. Keep the original database intact. Require operator approval before switching traffic, reconcile writes and prevent duplicate pushes. Roll back by stopping writes and reverting the connection after reconciling changes. No automatic production cutover.

[Hosted encryption and isolated restore procedure](OFFSITE.md)
