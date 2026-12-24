# Phase 18 | Fresh live Copilot evaluation

[Questions](live50-v6.json) · [First attempt](live50-v6-first.json) · [Retest](live50-v6-retest.json) · [Scoring method](LIVE50-V5.md)

We tested a new set of 50 authored questions against ten synthetic English reports in the deployed authority practice dashboard. Questions were frozen before the first attempt. One duplicate was replaced during preparation. Each incident has three related prompts, so these are not 50 independent incidents.

| Metric | First attempt 02b0c93 | Retest 13b9033 |
| --- | ---: | ---: |
| Overall | 47/50 | 50/50 |
| English | 16/17 | 17/17 |
| Hindi | 16/17 | 17/17 |
| Hinglish | 15/16 | 16/16 |
| Factual questions | 27/30 | 30/30 |
| Counts | 12/12 | 12/12 |
| Refusals or absent location | 8/8 | 8/8 |
| Exact citation sets required | 39/42 | 42/42 |
| Generated outputs matching normalized evidence | 27/27 | 30/30 |
| Browser median for generated answers | 1,347 ms | 1,296 ms |
| Browser p95 for generated answers | 2,275 ms | 2,059 ms |
| First and slowest generated answer | 2,782 ms | 2,707 ms |

Three prompts about a Bhopal playground returned no matching source. After adding playground and fence terminology and normalizing multiword Hindi and English expressions, all three returned the correct report. The retest reused the same questions. Use the 94% first-attempt score when discussing generalization.

Timing covers form submission through the final DOM result, including server inference and network for factual answers. No site login, page load or guaranteed server cold start is included. Answer checks compare with supplied evidence only. No conclusions about truth outside the synthetic reports or general hallucination rates follow from this test.

Run `node evaluation/live50-summary.mjs --v6` to reproduce the summary. The live browser runner accepts `--v6` after a fresh output path using the setup in the scoring method. The quality workflow now runs offline retrieval checks for both sets.
