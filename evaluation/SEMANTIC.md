# Authority retrieval benchmark

With backend requirements installed, install @electric-sql/pglite and @electric-sql/pglite-pgvector in a scratch npm directory and set NODE_PATH to its node_modules. Run python evaluation/vector.py from the repository root. The first run downloads public weights. No hosted inference key is required.

On the 45 authored queries against 15 reports, multilingual MiniLM retrieved the intended report first 36 times versus 10 for word overlap. Top-three hits were 38 versus 11. Top-one hits were 14 English, 15 Hindi and 7 Hinglish out of 15 each.

The 180 constructed pairs include 45 positives and nearby unrelated, stale and distant controls. At cosine >= 0.45 within 300 metres and two hours we saw 32 true positives, one false positive and 13 misses. Precision was 96.97% and recall 71.11%. This threshold was tuned using these examples. These are development results on synthetic examples, not estimates of field performance. Review suggestions manually. Never discard or verify reports based on similarity alone.

See vector-results.json for local measurements. Model timing excludes cold download and live request overhead.
