# Expanded source review

On an authority report choose Check for reuse. The browser scans every other report with the same media type in the loaded authority feed, regardless of dashboard filters. The previous ten-item cutoff is gone. Each click uses the current snapshot. Recheck for later submissions. There is no global internet search or persistent index. Downloads and video decoding can be costly. Stop comparison cancels the scan. Missing uploads and low-detail files are reported separately.

Exact byte matches skip repeated video decoding. Otherwise the [previous thumbnail rules](PHASE25.md) apply. CLIP now includes synthetic scenes and pasted-object descriptions in its experimental zero-shot screen. A separate local detector checks for five separated textured regions consistent with a common translation on a thumbnail up to 512 pixels wide. Repeating structures can cause false positives. Rescaling, rotation and lighting changes can hide copies. Generator or editor strings in the first 512 KiB of original photo data produce a citizen-side advisory before metadata removal. These strings can be absent, forged or left by harmless edits. Camera metadata remains local.

None of these heuristics proves fraud. Review the source, timing and corroborating reports before making decisions. No automated penalty applies.

## Reproduction

- node evaluation/source26.mjs tests synthetic 256-pixel grayscale arrays. With an 80-pixel copied square and small brightness perturbations the original grid detected 100/100 aligned copies and 0/100 shifted three pixels. Probing every offset detected 100/100 in both groups with 0/100 unrelated random controls flagged. One local run took 3.45 seconds for 300 cases. Six literal marker strings were recognized. This excludes media decoding and AI inference.
- node evaluation/reuse25.mjs reproduced 497/500 noisy photo grid matches and 500/500 video grid matches, with zero matches on 1,000 independently generated controls.
- Follow the [Phase 24 setup](PHASE24.md) for evaluation/media24.cjs. The loopback browser test now supplies twelve additional mock reports with identical attachments. It checked 24 pairs and found both distant duplicates beyond the previous cutoff. CLIP flagged the document fixture.
- No labeled corpus of generated or manipulated flood photographs was evaluated. Real-world sensitivity, specificity and improvement in AI-generated image detection remain unknown.
