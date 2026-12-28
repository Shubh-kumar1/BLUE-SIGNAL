# Evidence source checks

For a live report with a photo or video, choose **Check for reuse** in the authority dashboard. The browser downloads the current evidence and checks up to ten other uploads of each relevant type in feed order. Reviewers can open matching reports. A match can be an authorized relay or multiple observations of one event. No decision affects emergency priority or verification.

- SHA-256 compares received bytes. A 64-bit horizontal difference hash compares 9 by 8 grayscale thumbnails, with up to six different bits accepted. Flat or low-detail frames abstain. A video needs two corresponding sampled frames unless its bytes match exactly. Cropping, time shifts and strong alterations can defeat matching.
- The pinned CLIP model compares a photo with camera, illustration and screenshot descriptions. A non-camera top match at 0.80 or above prompts manual inspection. This experimental threshold has no measured real-world fraud accuracy. It cannot establish provenance, prove AI generation or rule out editing. The check is local, on demand and limited to accessible reports. It performs no internet reverse search.
- If matching reports are more than 2 km apart, the authority sees a location warning. Separately the citizen browser reads photo GPS before JPEG conversion, warns at the same threshold, and keeps camera coordinates off the server. Missing or modified metadata is possible. The pin may legitimately differ from the camera position.

## Evaluation

Run node evaluation/reuse25.mjs with Node 24. A seeded local run matched 497/500 perturbed photo grids and 500/500 perturbed three-frame sequences. No matches occurred among 500 independent random controls per type. The paired runs took 32 ms and 65 ms respectively excluding file decoding, network and inference. This tests pixel perturbations on generated thumbnails only. Production precision and recall are unknown.

Use the Phase 24 browser test with synthetic inputs. Its mock authority feed includes the same stored photo and clip on a second report about 111 km away. The test requires two exact matches and both GPS warnings.
