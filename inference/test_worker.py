"""Offline contract checks for the deployed workers. Run from inference/."""
import asyncio
from pathlib import Path
import time
import unittest
from unittest.mock import patch

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
import jwt

import main


class WorkerAuth(unittest.TestCase):
    def setUp(self):
        self.key = Ed25519PrivateKey.generate()
        public = self.key.public_key().public_bytes(
            serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo
        )
        self.mock = patch.object(Path, "read_bytes", return_value=public)
        self.mock.start()
        self.addCleanup(self.mock.stop)

    def request(self, audience, lifetime=60):
        now = int(time.time())
        token = jwt.encode({
            "iss": "bluesignal-login-v1", "aud": audience,
            "iat": now - 1, "exp": now + lifetime, "report_id": 7,
        }, self.key, algorithm="EdDSA")
        scope = dict(type="http", method="POST", path="/run",
                     headers=[(b"authorization", ("Bearer " + token).encode())])
        messages = []

        async def send(msg):
            messages.append(msg)

        asyncio.run(main.app(scope, None, send))
        return messages[0]["status"]

    @patch.object(main, "process", return_value=True)
    def test_worker_scopes(self, process):
        for index, target in ((True, "bluesignal-index"), (False, "bluesignal-inference")):
            with patch.object(main, "INDEX", index):
                for audience in ("practice", "bluesignal-api", "bluesignal-ingest",
                                 "bluesignal-index", "bluesignal-inference"):
                    self.assertEqual(self.request(audience), 200 if audience == target else 403)
                self.assertEqual(self.request(target, -1), 403)
        self.assertEqual(process.call_count, 2)

    @patch.object(main, "INDEX", False)
    @patch.object(main, "process", return_value=False)
    def test_lost_lease(self, process):
        self.assertEqual(self.request("bluesignal-inference"), 409)
