# BlueSignal roadmap

## Limitations and next work

The benchmarks use local tests, small authored fixtures, modeled historical data or simulations. They do not demonstrate adoption, sustained production capacity or general accuracy. Weather availability, map tiles, browser permissions and provider quotas affect the experience.

The existing deployment is a portfolio system. Persistent hosted Grafana, independent backup restoration, tested disaster recovery targets and field trials remain open. Validate permissions, consent, sensitive data retention, accessibility and operating procedures before real emergency use.

Phase 28 tests a local texture classifier on held-out flood photos. See evaluation/PHASE28.md.

Phase 27 measures photo warnings and distinguishes widespread repetitions from weak clues. Generated scenes often pass. See evaluation/PHASE27.md.

Phase 26 expands reuse checks to the loaded feed and screens for copied regions and generation cues. See evaluation/PHASE26.md.

Phase 25 screens for reused media, document or illustration cues and location mismatches. See evaluation/PHASE25.md.

Phase 24 compares text, photos, sampled video and transcribed speech on one report. Scores cannot authenticate media. See evaluation/PHASE24.md.

Phase 23 delivers text and GPS before a separate silent video clip. Keep the reporting page open for compression and resumable transfer. See evaluation/PHASE23.md.

Phase 22 lets a prepared, powered browser queue emergency text and a pin, use saved landmarks and hand an encrypted copy to a trusted citizen. Authorities see it only after upload. See evaluation/PHASE22.md.

Phase 21 requires zero missed floods for candidate review. The revised photo trial reduced false alarms from 12 to 9 on the original split but missed six floods on a second split. Live alerts remain unchanged. See evaluation/PHASE21.md.

Phase 20 prioritizes feedback and evaluates candidate flood thresholds on later reviews. See evaluation/PHASE20.md. The offline candidate missed additional floods and was rejected.

Phase 19 records authority corrections and agreement in PostgreSQL with model-specific revision history. See evaluation/PHASE19.md. Model training and incident verification remain separate.

Phase 17 automates multilingual Copilot checks on 50 synthetic questions, 18 altered claims and 18 controls. See evaluation/PHASE17.md for citation rules, latency limits and scope.

Phase 15 runs local encrypted backups and daily GitHub-hosted backups with isolated PostgreSQL 17 restores. Production snapshot checks passed with PostGIS and pgvector. See recovery/OFFSITE.md. Independent key custody and timed failover remain open.

Phase 14 is this knowledge base. Earlier planning used that number for resilience work. Keep future proposals separate from completed changes. Update the master context, generated copies and benchmark links when behavior changes.
