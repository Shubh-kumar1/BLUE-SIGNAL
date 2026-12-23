# Phase 11 · Retrieval and guardrails

A near match could outrank an exact place. Untrusted text could also introduce instructions or distort a generated claim.

Rerank eligible rows using multilingual concepts, BM25, vector similarity and exact phrases. Normalize directives in questions and evidence. Check ordered terms, quantities and selected relations before accepting prose.

All 12 crafted place tests ranked correctly. The screen rejected 10/10 unsupported variants versus 6/10 before. The 12 instruction probes are development fixtures. New attacks and subtle contradictions remain possible.

[Milestone 3867e6d](https://github.com/Shubh-kumar1/BLUE-SIGNAL/commit/3867e6d) · [Implementation](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/frontend/src/utils/hybrid.js) · [Evidence](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/evaluation/PHASE11.md)

[Return to knowledge base](../KNOWLEDGE.md)
