# BlueSignal roadmap

## Limitations and next work

The benchmarks use local tests, small authored fixtures, modeled historical data or simulations. They do not demonstrate adoption, sustained production capacity or general accuracy. Weather availability, map tiles, browser permissions and provider quotas affect the experience.

The existing deployment is a portfolio system. Persistent hosted Grafana, independent backup restoration, tested disaster recovery targets and field trials remain open. Validate permissions, consent, sensitive data retention, accessibility and operating procedures before real emergency use.

Phase 15 schedules encrypted daily PostgreSQL dumps on D: and weekly synthetic restore tests in GitHub Actions. See recovery/README.md. Live archives passed decoding. A separate machine recovery test and a full private restore with both extensions remain open.

Phase 14 is this knowledge base. Earlier planning used that number for resilience work. Keep future proposals separate from completed changes. Update the master context, generated copies and benchmark links when behavior changes.
