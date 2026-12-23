# BlueSignal knowledge base

[Master context](../BLUESIGNAL_MASTER_CONTEXT.md) · [AI prompt and sharing](AI_HANDOVER.md) · [Full report PDF](BlueSignal-Handbook.pdf)

[Learning path](LEARNING.md) · [History](../DEVELOPMENT_HISTORY.md) · [Architecture diagrams](engineering.md) · [Database](../DATABASE_SCHEMA.md) · [AI systems](../AI_ML_DOCUMENTATION.md) · [Benchmarks](../BENCHMARKS.md) · [Deployment](delivery.md) · [Monitoring](../monitoring/README.md) · [Interview questions](../INTERVIEW_PREPARATION.md) · [Limitations and roadmap](../PROJECT_ROADMAP.md)

## Phase index

- [Phase 1 · Cited Copilot](phases/phase-01.md)
- [Phase 2 · Faster multilingual answers](phases/phase-02.md)
- [Phase 3 · Multimodal review](phases/phase-03.md)
- [Phase 4 · Incident investigation](phases/phase-04.md)
- [Phase 5 · Model quality monitoring](phases/phase-05.md)
- [Phase 6 · API performance and access](phases/phase-06.md)
- [Phase 7 · Portfolio and evidence](phases/phase-07.md)
- [Phase 8 · Continuous delivery](phases/phase-08.md)
- [Phase 9 · Observability](phases/phase-09.md)
- [Phase 10 · Geospatial hotspots](phases/phase-10.md)
- [Phase 11 · Retrieval and guardrails](phases/phase-11.md)
- [Phase 12 · Three-day river forecasts](phases/phase-12.md)
- [Phase 13 · Responsive web redesign](phases/phase-13.md)

## Maintaining the handover

Use BLUESIGNAL_MASTER_CONTEXT.md as the narrative source. Mirror changed chapters in DEVELOPMENT_HISTORY.md and the relevant phase files. Update linked topic summaries and interview answers. Run `python docs/handbook.py` from the repository root with ReportLab and pypdf installed, then `node ci/knowledge.mjs`. Review the rendered pages and verify new metrics against their raw results. The CI check covers structural consistency and local links. It cannot validate the truth of a claim or detect every stale summary.
