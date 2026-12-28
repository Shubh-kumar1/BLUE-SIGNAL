# Priority video evidence

Real citizens can choose a video instead of a photo. On a supported browser the outbox saves up to 100 MiB locally. The normal report request carries the text and pin, never the video bytes. After acknowledgement the queue atomically changes the local record to a separate video task. A short reference helps identify a report on lost acknowledgement.

Keep the reporting page visible with battery saver off. The browser re-encodes up to the first 30 seconds in real time with canvas and MediaRecorder, VP8 WebM, at most 640 pixels on the long edge, 15 fps target and no sound. It replaces the local original with the result before sending any chunks. A failed or interrupted encode must restart. Compression is lossy and size savings vary. A lack of local storage can prevent initial saving. Remove the video to send text in that case.

The API returns the committed offset by report and upload UUID. Each aligned 256 KiB PUT checks ownership, total, order and size. Identical repeats are idempotent. A PostgreSQL transaction lock serializes appends and quota reservations. Only authorities can fetch completed evidence. Open a marked report and choose Check video evidence. A marker alone does not imply successful upload. The server checks a WebM signature, not full codec validity. No video AI or public video feed.

Limits are 4 MiB per clip and 32 MiB aggregate reserved payload, excluding storage overhead and backups. An unfinished reservation idle for seven days can be reclaimed on a new upload. Completed video stays until its report is removed. Reaching capacity pauses video only. Free service quotas and cold starts still apply.

## Outage benchmark

Use the [Phase 22 setup](PHASE22.md) and run node evaluation/video23.cjs. Three consecutive Chrome runs on the loopback mock API saved a synthetic noisy 960 × 540 video offline. Each lost the reply after the first committed chunk, reloaded offline, reconnected and decoded a 640-pixel-wide clip. Every run recorded one report POST and exactly three offsets (0, 262144, 524288).

| Run | Input bytes | Encoded bytes | Report acknowledgement ms | First chunk ms |
| --- | ---: | ---: | ---: | ---: |
| 1 | 21720759 | 720201 | 27 | 5954 |
| 2 | 21897754 | 674223 | 30 | 5868 |
| 3 | 21719635 | 663252 | 32 | 5820 |

Times start at reconnect. The median report acknowledgement was 30 ms and the median first chunk arrived at 5868 ms. This synthetic noise test does not predict real footage size, production latency or field performance. Separate FastAPI tests cover incomplete playback, wrong owner, authorization, invalid format, offset conflicts, duplicate writes and capacity.
