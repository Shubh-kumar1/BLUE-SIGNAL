# BlueSignal during a blackout

A citizen can record evidence now and carry it to connectivity. A queued report has no server acknowledgement. Never rely on this queue for immediate rescue.

1. Before losing service, sign in on a powered device, load the reporting screen and allow the service worker to install. Save named pins for familiar places on that browser. Clear them on shared devices. The bundled Natural Earth overview shows coastlines and saved points only. It cannot show street conditions or safe routes.
2. Select Battery saver to reduce map traffic, motion and GPS demands. Emergency text skips the map and photo. Select a saved place or use GPS if available. This is a web report, not an SMS. Check the outbox. Keep browser storage intact.
3. A trusted citizen with their own prepared session can select Receive by QR. On the original pending report choose Share by QR and scan the receiver's code. They scan the resulting encrypted QR, check the details and consent to saving a copy. Only share with someone allowed to read and forward the pin. Use short text. The payload limit is 1,000 UTF-8 bytes including metadata. The exchange rejects reports older than 24 hours. Closing the receiver dialog loses the pairing key.
4. Reconnect and check the outbox. Reopen the site and sign in again if background sync is unavailable or credentials expired. Only a successful upload makes a report available for authority review. If both reconnect the original and labelled relay can both arrive. Compare location, time and description before acting.

The two devices use ephemeral P-256 ECDH and AES-GCM via Web Crypto. Practice and real sessions have separate pairing prefixes. No password, token or photo is relayed. The envelope protects the transfer. It does not authenticate a witness or encrypt the local outbox. Review submissions as unverified. No power means no device operation.

## Repeatable outage test

Build frontend with VITE_API_BASE_URL=http://127.0.0.1:47222 and run node evaluation/outage22.cjs from the repository root with Chrome installed and playwright-core on NODE_PATH. Use a separate normal build for deployment.

Five consecutive runs with two synthetic Chrome contexts each, simulated GPS, 390 × 844 viewport and QR PNG imports. Both browsers reloaded offline. Each run recorded zero uploads before reconnect and one correct text and pin upload to the loopback API when only the recipient reconnected. The sender retained its original.

| Elapsed ms | 1 | 2 | 3 | 4 | 5 | Median |
| --- | --- | --- | --- | --- | --- | --- |
| Save click to outbox button | 44 | 48 | 50 | 40 | 47 | 47 |
| Pairing image through relay review | 405 | 409 | 376 | 422 | 406 | 406 |
| Recipient reconnect through queue removal | 45 | 38 | 31 | 44 | 45 | 44 |

These numbers exclude physical camera scanning, human review, production network and database latency. Battery consumption and field reliability were not measured.
