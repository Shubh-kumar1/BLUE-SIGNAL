# Hosted encrypted recovery

Open GitHub Actions → Encrypted PostgreSQL recovery. A manual run defaults to a synthetic fixture. Only a successful **bluesignal-** artifact run counts as a verified production backup. A fixture artifact contains generated data only. A failed drill can still produce an encrypted archive. Investigate before using it.

The workflow uses GitHub-hosted Linux in this public repository. Only main can use the bs-offsite environment. Protect main, review workflow changes and restrict write access. Anyone with repository access may download ciphertext. The runner handles sensitive plaintext temporarily. Never enable debug logs or share the private key. The dump excludes grants and ownership on restore. Retention is 14 days. A dump above 10 MiB stops the job. Check GitHub Actions failures, scheduled-run inactivity and Neon transfer quotas.

Each capture exports a repeatable-read snapshot for pg_dump and fingerprints rows from that snapshot. A disposable PostgreSQL 17 cluster with a private Unix socket restores the dump transactionally. The workflow checks PostGIS and vector, then compares counts and SHA-256 digests of every public application table including photo data. Extension-managed spatial_ref_sys is excluded from row comparison. No app, worker or notification service runs in this cluster.

For recovery, extract bluesignal.dump.age on a trusted machine and use age -d -i D:\BlueSignal-Recovery\restore.agekey bluesignal.dump.age piped directly into pg_restore in a binary-safe shell like bash. Target a new isolated database only. Use --no-owner --no-acl --exit-on-error --single-transaction and apply the validation steps above. Never pipe binary data through Windows PowerShell 5. Keep a separate secure offline copy of the portable private key before relying on device-loss recovery. Losing the only key makes every hosted artifact unreadable.

## Daily operation

At 01:42 UTC daily (07:12 India time), GitHub runs the production capture and restore with the laptop offline. Scheduled starts can be delayed. Check daily for a successful production run and a downloadable artifact. Public repository schedules can pause after 60 days without repository activity. Re-enable in Actions if needed. For a manual production retry on main, uncheck the synthetic fixture option.

The bs-offsite environment holds BS_ARCHIVE_HOST and BS_ARCHIVE_PASSWORD. The dedicated bs_archive_reader has SELECT on public tables and sequences. Default grants cover objects created by the provisioning database owner. Review grants after migration ownership changes. Rotate the reader password in Neon and update the matching environment secret together. Keep the age identity outside GitHub.
