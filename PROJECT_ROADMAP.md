# BlueSignal roadmap

## Limitations and next work

The benchmarks use local tests, small authored fixtures, modeled historical data or simulations. They do not demonstrate adoption, sustained production capacity or general accuracy. Weather availability, map tiles, browser permissions and provider quotas affect the experience.

The existing deployment is a portfolio system. Persistent hosted Grafana, independent backup restoration, tested disaster recovery targets and field trials remain open. Validate permissions, consent, sensitive data retention, accessibility and operating procedures before real emergency use.

Phase 15 runs local encrypted backups and daily GitHub-hosted backups with isolated PostgreSQL 17 restores. Production snapshot checks passed with PostGIS and pgvector. See recovery/OFFSITE.md. Independent key custody and timed failover remain open.

Phase 14 is this knowledge base. Earlier planning used that number for resilience work. Keep future proposals separate from completed changes. Update the master context, generated copies and benchmark links when behavior changes.
