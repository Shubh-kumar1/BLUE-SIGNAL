import hashlib
import os
import unittest
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import telemetry as t


class TestTelemetry(unittest.TestCase):
    def setUp(self):
        self.app = FastAPI()
        self.app.add_middleware(t.Observe)
        self.app.get("/internal/traces")(t.traces)

        @self.app.get("/test/{identifier}")
        def check(identifier: str):
            if identifier == "bad":
                raise ValueError("secret-payload")
            t.remember(999)
            return {}

        self.client = TestClient(self.app, raise_server_exceptions=False)
        key = "private-test-token-" * 3
        env = patch.dict(os.environ, METRICS_TOKEN_SHA256=hashlib.sha256(key.encode()).hexdigest())
        env.start()
        self.addCleanup(env.stop)
        self.auth = {"Authorization": "Bearer " + key}

    def test_private(self):
        self.assertEqual(self.client.get("/internal/traces").status_code, 403)
        self.assertEqual(self.client.get("/internal/traces", headers=self.auth).status_code, 200)

    def test_link_worker(self):
        tid = "1" * 32
        response = self.client.get("/test/sensitive?name=secret", headers={
            "traceparent": f"00-{tid}-2222222222222222-01"})
        self.assertEqual(response.headers["x-trace-id"], tid)
        with t.stage("job", 999):
            with t.stage("clip"):
                pass
        rows = self.client.get("/internal/traces", headers=self.auth).json()["spans"]
        request, model, job = [s for s in rows if s["trace_id"] == tid][-3:]
        self.assertEqual(request["parent"], "2"*16)
        self.assertEqual(job["parent"], request["span_id"])
        self.assertEqual(model["parent"], job["span_id"])
        self.assertNotIn("sensitive", str(rows))
        self.assertNotIn("secret", str(rows))

    def test_errors(self):
        self.assertEqual(self.client.get("/test/bad").status_code, 500)
        with self.assertRaises(ValueError):
            with t.stage("minilm"):
                raise ValueError("secret-payload")
        self.assertTrue(t.recent[-1]["error"])
        self.assertTrue(t.recent[-2]["error"])
        output = t.generate_latest(t.registry).decode()
        self.assertIn('code="500",route="/test/{identifier}"', output)
        self.assertIn('result="error",stage="minilm"', output)
        self.assertNotIn("secret-payload", output)

