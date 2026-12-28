# Photo source evaluation

Flag means a reviewer sees a visual warning. A positive is a generated scene or a deliberately altered photo. A false alarm is a warning on a presumed-real control. This measures the browser photo check, excluding GPS, source metadata and cross-report reuse.

## Inputs and limitations

Twenty flood-labeled controls from [annghoang/flood-detection](https://huggingface.co/datasets/annghoang/flood-detection/tree/main/data/testset_images/flood) were presumed real. Their provenance is not independently authenticated. Each was paired with a copy-move edit. A rectangle covering 34% of image width and 40% of height was copied horizontally inside the same scene. Twenty generated scenes came from [Synthetic Images Flood Scenario](https://zenodo.org/records/18400720), using the images folder. The first available files were used. The sample is small, paired and enriched for alterations. Source differences and one edit type limit generalization. No raw images are committed.

## Results

| Screen | Flagged edits | Flagged generated | False alarms | Accuracy | Precision | Recall |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Phase 26 and all Phase 27 cues | 20/20 | 3/20 | 3/20 | 66.7% | 88.5% | 57.5% |
| Suppress limited repeats | 20/20 | 1/20 | 2/20 | 65% | 91.3% | 52.5% |
| Candidate alone at 0.95 | 4/20 | 1/20 | 4/20 | 35% | 55.6% | 12.5% |

The published UI preserves the 15% false alarm rate and 17 misses. Only one generated image triggered CLIP directly. Two others had limited repetition. The updated detector distinguishes five matching patches from at least eight spanning 32 pixels on both axes. This distinction was developed on this sample. It is not an independent validation. Widespread repetition appeared on all 20 edits and no other cases. Model matches are weak clues. The dedicated classifier performed worse and stays out of the website.

## Reproduction

Run node evaluation/metrics27.mjs to replay [scores](scores27.json). For inference obtain the source files listed there, verify SHA-256 and name them real0.jpg through real19.jpg and ai0.jpg through ai19.jpg by index i. Edited cases use the same source bytes as their controls. Build frontend and run node evaluation/photos27.cjs DATA_DIRECTORY ISOLATED_CHROME_PROFILE with Chrome and playwright-core. The runner applies browser resizing and JPEG quality 0.84. The original run used Phase 26 CLIP scores and replayed revised patch checks on the same images. The CLIP prompts and weights were unchanged. For the rejected classifier only, apply candidate27.patch in a disposable checkout before rebuilding and pass synthetic as the last argument. The patch pins the [experimental model](https://huggingface.co/onnx-community/ai-image-detection-ONNX).
