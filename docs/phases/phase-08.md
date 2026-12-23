# Phase 8 · Continuous delivery

A successful local build can conceal missing dependencies or migration failures. Clean runners test each release.

GitHub Actions builds the frontend and login function, runs API and worker tests, checks disposable databases and exercises ONNX models. Vercel checks the exact main revision before production publication.

Compare revision.json to the commit and check the follow-up production workflow. A failed smoke check needs investigation. Render and Neon releases have separate lifecycles.

[Milestone 1658022](https://github.com/Shubh-kumar1/BLUE-SIGNAL/commit/1658022) · [Implementation](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/.github/workflows/quality.yml) · [Evidence](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/docs/delivery.md)

[Return to knowledge base](../KNOWLEDGE.md)
