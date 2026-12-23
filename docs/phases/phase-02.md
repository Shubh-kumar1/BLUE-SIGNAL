# Phase 2 · Faster multilingual answers

A slow first model download delayed even simple lookups. The UI can answer from a filtered snapshot before a generative summary arrives.

SmolLM2 135M runs on native Node CPU with packaged weights. The browser can also generate locally. Ambiguous queries have a bounded semantic wait. Hindi and Hinglish aliases help match English evidence.

The first V4 run passed 48/50. A Hindi shed question and a Chennai count failed. The corrected replay passed 50/50. Only the former measures the first attempt.

[Milestone 418649d](https://github.com/Shubh-kumar1/BLUE-SIGNAL/commit/418649d) · [Implementation](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/frontend/api/copilot.mjs) · [Evidence](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/evaluation/COPILOT-MULTILINGUAL.md)

[Return to knowledge base](../KNOWLEDGE.md)
