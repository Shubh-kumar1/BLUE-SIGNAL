# Flood photo texture screen

An experimental local ridge classifier adds a review cue when an authority selects Check for reuse. A nonnegative margin raises the cue. The margin is not an authenticity probability. CLIP still checks for screenshots and the existing repeated-patch and reuse checks remain separate. Nothing changes priority or verification.

## Paired holdout

| Browser screen | Flagged generated | Flagged controls | Accuracy | Precision | Recall | False alarm rate |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Previous | 2/20 | 1/20 | 52.5% | 66.7% | 10% | 5% |
| Revised | 20/20 | 1/20 | 97.5% | 95.2% | 100% | 5% |
| Texture alone at 512 px JPEG quality 0.75 | 20/20 | 2/20 | 95% | 90.9% | 100% | 10% |

The original [15% result](PHASE27.md) was on another sample now included in training. The comparison above uses identical new images and production JPEG settings for the first two rows. Positives are generated scenes only. Real controls are presumed genuine, without independent authentication. No credit for detecting edited copies is included.

Each class comes from one collection. The model may learn camera, compression or collection signatures. The sample is small and the holdout comes from the same collections as training. No independent generator or field generalization is established. The heavier compression variant doubles control alerts. Always request original evidence and corroboration.

## Reproduction

Use [generated images](https://zenodo.org/records/18400720) and [flood-labeled controls](https://huggingface.co/datasets/annghoang/flood-detection/tree/main/data/testset_images/flood) from the Phase 27 sources. The [input hashes](manifest28.json) identify all 160 unique files. Use realN.jpg and aiN.jpg in two directories, mapping negative indices to the original 0 through 19 by adding 20. Indices 0 through 39 and the original 20 per class train the model. Indices 40 through 59 are held out. Raw images remain outside Git.

Run node evaluation/replay28.mjs to replay the paired decisions. To retrain, build the frontend and use node evaluation/texture28.cjs OLD_DIR NEW_DIR with Chrome and playwright-core. Capture stdout as UTF-8 JSON lines. Run python evaluation/train28.py FEATURES MODEL_JSON with NumPy. The model uses 75 measurements of texture, gradient, color residual and local flatness quantiles on 256-pixel square resamples. Both JPEG variants of each training photo are grouped in training. Ridge penalty is 10 and the threshold is zero.

The previous worker was measured using evaluation/photos27.cjs with indices 40 to 59 and kinds real and ai. The release replay uses those unchanged CLIP and copy signals and JavaScript classifier margins. See scores28.json. No production report data was used.
