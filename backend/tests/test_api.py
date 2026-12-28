import base64
import json
import os
import tempfile
import threading
import time
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch


_test_directory = tempfile.TemporaryDirectory(prefix="bluesignal-api-tests-")
os.environ.update(
    {
        "DATABASE_URL": f"sqlite:///{_test_directory.name}/test.db?check_same_thread=false",
        "SECRET_KEY": "test-secret-key-that-is-at-least-32-characters",
        "AUTHORITY_REGISTRATION_TOKEN": "test-authority-invitation",
        "CORS_ORIGINS": "http://testserver",
        "LOAD_AI_MODELS": "false",
        "MANUAL_REVIEW_ONLY": "false",
        "APP_ENV": "test",
        "RENDER": "false",
        "UPLOAD_FOLDER": f"{_test_directory.name}/uploads",
    }
)

from fastapi.testclient import TestClient
from sqlalchemy import select

from app import main
from app.database import Base, SessionLocal, engine
from app.models.ai_job import AIJob
from app.models.post import Post
from app.models.report import Report
from app.models.user import User
from app.services.classification_service import ClassificationResult, ImageClassificationResult


class BlueSignalAPITests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        Base.metadata.create_all(engine)
        cls.client_context = TestClient(main.app)
        cls.client = cls.client_context.__enter__()

    @classmethod
    def tearDownClass(cls):
        cls.client_context.__exit__(None, None, None)
        engine.dispose()
        _test_directory.cleanup()

    def setUp(self):
        main.app.state.ai_job_worker.stop()
        Base.metadata.drop_all(engine)
        Base.metadata.create_all(engine)
        main.app.state.ai_job_worker.start()

    def register(self, username: str, role: str = "citizen", **extra):
        return self.client.post(
            "/api/auth/register",
            json={
                "username": username,
                "email": f"{username}@example.com",
                "password": "testpass123",
                "role": role,
                "full_name": f"Test {username}",
                **extra,
            },
        )

    def login(self, username: str) -> str:
        response = self.client.post(
            "/api/auth/login",
            json={"username": username, "password": "testpass123"},
        )
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()["token"]

    @patch.dict(os.environ, {"MANUAL_REVIEW_ONLY": "true"})
    def test_video_resume(self):
        from uuid import uuid4
        from app import videos
        self.register("sender")
        self.register("another")
        self.register("viewer", "authority", authority_registration_token="test-authority-invitation")
        sender, other, viewer = [self.auth(self.login(n)) for n in ("sender", "another", "viewer")]
        result = self.client.post("/api/auth/citizen/posts", headers=sender,
            json=dict(title="Water", description="Test gate", latitude=25, longitude=80, location_name="Gate"))
        path = "/api/videos/" + str(result.json()["report_id"])
        url = path + "/" + str(uuid4())
        first = b"\x1a\x45\xdf\xa3webm".ljust(videos.CHUNK, b"x")

        def put(offset, data, headers=sender):
            return self.client.put(url, headers={**headers, "Content-Type": "application/octet-stream"},
                params={"offset": offset, "total": len(first)+1}, content=data)

        self.assertEqual(put(0, first, other).status_code, 404)
        self.assertEqual(put(len(first), b"z").status_code, 409)
        self.assertEqual(put(0, first+b"x").status_code, 413)
        self.assertEqual(put(0, bytes(len(first))).status_code, 415)
        with patch.object(videos, "BUDGET", 1):
            self.assertEqual(put(0, first).status_code, 507)
        self.assertEqual(put(0, first).status_code, 200)
        self.assertEqual(put(0, first).json()["offset"], len(first))
        self.assertEqual(self.client.get(path, headers=viewer).status_code, 404)
        self.assertEqual(self.client.get(url, headers=sender).json()["offset"], len(first))
        self.assertEqual(put(len(first), b"z").status_code, 200)
        self.assertEqual(self.client.get(path, headers=sender).status_code, 403)
        self.assertEqual(self.client.get(path, headers=viewer).content, first+b"z")
        import io
        import wave
        wav = io.BytesIO()
        with wave.open(wav, "wb") as voice:
            voice.setparams((1, 2, 16000, 0, "NONE", "NONE"))
            voice.writeframes(bytes(300000))
        for kind, blob in (("audio", wav.getvalue()), ("photo", b"\xff\xd8\xfftest")):
            for i in range(0, len(blob), videos.CHUNK):
                r = self.client.put(url, headers={**sender, "Content-Type": "application/octet-stream"},
                    params={"kind": kind, "offset": i, "total": len(blob)}, content=blob[i:i+videos.CHUNK])
                self.assertEqual(r.status_code, 200, r.text)
            self.assertEqual(self.client.get(path+"?kind="+kind, headers=viewer).content, blob)
            self.assertEqual(self.client.get(path+"?kind="+kind, headers=other).status_code, 403)
        self.assertEqual(self.client.get(path, headers=viewer).content, first+b"z")
        self.assertEqual(self.client.get(path+"?kind=bad", headers=viewer).status_code, 422)

    def auth(self, token: str) -> dict[str, str]:
        return {"Authorization": f"Bearer {token}"}

    @patch.dict(os.environ, {"MANUAL_REVIEW_ONLY": "true",
                             "VAPID_PRIVATE_KEY": base64.urlsafe_b64encode(bytes(range(32))).decode().rstrip("=")})
    def test_encrypted_push_routing(self):
        from requests import Response
        from app.push import Subscription
        self.register("reporter")
        self.register("other")
        self.register("reviewer", "authority", authority_registration_token="test-authority-invitation")
        users = [self.auth(self.login(name)) for name in ("reporter", "other", "reviewer")]
        path = "/api/push/subscriptions"
        key = self.client.get("/api/push/key", headers=users[0]).json()["key"]
        device = {"endpoint": "https://localhost/fake", "keys": {"p256dh": key, "auth": "A" * 22}}
        self.assertEqual(self.client.post(path, headers=users[0], json=device).status_code, 400)
        ids = []
        for i, headers in enumerate(users):
            device["endpoint"] = f"https://fcm.googleapis.com/fcm/send/test{i}"
            ids.append(self.client.post(path, headers=headers, json=device).json()["id"])
        self.client.delete(path + "/" + ids[2], headers=users[0])
        response = Response()
        response.status_code = 201
        with patch("app.push.ProviderSession.post", return_value=response) as send:
            created = self.client.post("/api/auth/citizen/posts", headers=users[0],
                                       json={"description": "Rain", "latitude": 19, "longitude": 72})
            report = created.json()["report_id"]
            self.assertEqual(send.call_count, 1)
            self.assertTrue(send.call_args.args[0].endswith("test2"))
            self.assertIn("Authorization", send.call_args.kwargs["headers"])
            self.assertNotIn(b"Rain", send.call_args.kwargs["data"])
            response.status_code = 410
            for _ in range(2):
                self.client.post(f"/api/auth/authority/hotspots/{report}/verify", headers=users[2])
            self.assertEqual(send.call_count, 2)
            self.assertTrue(send.call_args.args[0].endswith("test0"))
        with SessionLocal() as db:
            self.assertIsNone(db.get(Subscription, ids[0]))
            self.assertIsNotNone(db.get(Subscription, ids[1]))

    @patch.dict(os.environ, {"MANUAL_REVIEW_ONLY": "true", "LOCAL_AI_ONLY": "false", "GEMINI_API_KEY": "fixture",
                             "GROQ_API_KEY": "fixture", "GEMINI_FREE_ONLY_CONFIRMED": "false",
                             "GROQ_FREE_ONLY_CONFIRMED": "false"})
    def test_free_only_fallback(self):
        from unittest.mock import Mock
        from requests import HTTPError
        self.register("observer")
        self.register("reviewer", "authority", authority_registration_token="test-authority-invitation")
        citizen = self.auth(self.login("observer"))
        authority = self.auth(self.login("reviewer"))
        created = self.client.post("/api/auth/citizen/posts", headers=citizen,
                                   json={"description": "Road flooded call 9999999999", "latitude": 19.123,
                                         "longitude": 72.345, "location_name": "Private landmark"})
        path = "/api/auth/authority/hotspots/%s/analyze" % created.json()["report_id"]
        with patch("app.ai_fallback.requests.post") as send:
            self.assertEqual(self.client.post(path, headers=citizen).status_code, 403)
            self.assertEqual(self.client.post(path, headers=authority).status_code, 503)
            send.assert_not_called()
            os.environ.update(GEMINI_FREE_ONLY_CONFIRMED="true", GROQ_FREE_ONLY_CONFIRMED="true")
            gemini, groq = Mock(), Mock()
            gemini.json.return_value = {"candidates": [{"content": {"parts": [{"text": "0"}]}}]}
            groq.json.return_value = {"choices": [{"message": {"content": "1"}}]}
            send.side_effect = [gemini, HTTPError(), groq, HTTPError(), HTTPError()]
            self.assertEqual(self.client.post(path, headers=authority).json()["provider"], "GEMINI")
            self.assertEqual(self.client.post(path, headers=authority).json()["provider"], "GROQ")
            self.assertEqual(self.client.post(path, headers=authority).status_code, 503)
            for call in send.call_args_list:
                for private in ("9999999999", "19.123", "72.345", "Private landmark"):
                    self.assertNotIn(private, str(call))

    @patch.dict(os.environ, {"MANUAL_REVIEW_ONLY": "true"})
    def test_model_review_is_authority_only_and_revision_checked(self):
        self.register("source")
        self.register("annotator", "authority", authority_registration_token="test-authority-invitation")
        citizen = self.auth(self.login("source"))
        auth = self.auth(self.login("annotator"))
        created = self.client.post("/api/auth/citizen/posts", headers=citizen,
                                   json={"description": "Heavy rain", "latitude": 19, "longitude": 72}).json()
        root = "/api/auth/authority/hotspots"
        base = root + "/" + str(created["report_id"])
        path = base + "/reviews/text"
        payload = dict(label="drainage or rain concerns", model="distilbert-hybrid-v2", revision=0,
                       prediction="flooding or rising water", analyzed_at="stale")
        def put(data, headers=auth):
            return self.client.put(path, headers=headers, json=data)
        self.assertEqual(put(payload, citizen).status_code, 403)
        self.assertEqual(put(payload).status_code, 409)
        pred = dict(label="flooding or rising water", score=0.86)
        self.client.put(base + "/scores/text", headers=auth, json=pred)
        self.assertEqual(put(payload).status_code, 409)
        self.assertEqual(self.client.get(path, headers=citizen).status_code, 403)
        payload["analyzed_at"] = self.client.put(base + "/scores/text", headers=auth, json=pred).json()["analyzed_at"]
        self.assertEqual(put(dict(payload, prediction="other")).status_code, 409)
        self.assertEqual(put(dict(payload, reason="untrusted text")).status_code, 422)
        self.assertEqual(put(dict(payload, label="unknown")).status_code, 422)
        self.assertEqual(put(dict(payload, model="obsolete")).status_code, 409)
        self.assertEqual(put(dict(payload, reason="context")).json()["revision"], 1)
        self.assertEqual(put(dict(payload, reason="context", revision=1)).status_code, 409)
        self.assertEqual(put(payload).status_code, 409)
        self.assertEqual(put(dict(payload, revision=1, label=pred["label"])).json()["revision"], 2)
        row = self.client.get(root, headers=auth).json()["hotspots"][0]
        history = self.client.get(path, headers=auth).json()["items"]
        self.assertEqual([r["revision"] for r in history], [2, 1])
        self.assertEqual(history[1]["reason"], "context")
        self.assertEqual(history[1]["score"], 0.86)
        self.assertEqual(self.client.get(base + "/reviews/photo", headers=auth).json()["items"], [])
        self.assertFalse(row["verified"])
        self.assertEqual(row["browser_analysis"]["text"]["score"], 0.86)
        self.assertEqual(row["browser_analysis"]["reviews"]["text"]["revision"], 2)

    @patch.dict(os.environ, {"MANUAL_REVIEW_ONLY": "true"})
    def test_authority_scores_are_idempotent_and_separate_from_verification(self):
        self.register("writer")
        self.register("reader", "authority", authority_registration_token="test-authority-invitation")
        citizen, reviewer = self.auth(self.login("writer")), self.auth(self.login("reader"))
        report = self.client.post("/api/auth/citizen/posts", headers=citizen,
                                  json={"description": "Flood water", "latitude": 19, "longitude": 72}).json()
        root = "/api/auth/authority/hotspots"
        path = root + "/" + str(report["report_id"]) + "/scores/"
        score = {"label": "flooding or rising water", "score": 0.97}
        self.assertEqual(self.client.put(path + "text", headers=citizen, json=score).status_code, 403)
        for invalid in [dict(score, score=1.1), dict(score, label="verified")]:
            self.assertEqual(self.client.put(path + "text", headers=reviewer, json=invalid).status_code, 422)
        photo = {"label": "a river, lake or sea", "score": 0.51}
        self.assertEqual(self.client.put(path + "photo", headers=reviewer, json=photo).status_code, 422)
        original = self.client.put(path + "text", headers=reviewer, json=score).json()
        repeated = self.client.put(path + "text", headers=reviewer, json=dict(score, score=0.22)).json()
        self.assertEqual(original, repeated)
        row = self.client.get(root, headers=reviewer).json()["hotspots"][0]
        self.assertEqual(row["browser_analysis"]["text"]["score"], 0.97)
        self.assertFalse(row["verified"])
        self.assertEqual(row["status"], "pending_review")

    @patch.dict(os.environ, {"MANUAL_REVIEW_ONLY": "true", "SERVER_SCORES": "true"})
    def test_dashboard_independent_analysis(self):
        worker = main.app.state.ai_job_worker
        worker.stop()
        self.register("offlinewriter")
        headers = self.auth(self.login("offlinewriter"))
        created = self.client.post("/api/auth/citizen/posts", headers=headers,
                                   data={"description": "Road flooded", "latitude": 19, "longitude": 72},
                                   files={"image": ("test.jpg", b"\xff\xd8\xffsample", "image/jpeg")})
        self.assertEqual(created.status_code, 202, created.text)
        result = {"label": "flooding or rising water", "score": 0.99, "source": "server"}
        worker.process_report = main.process_free_job
        worker.on_change = main.queue_stream_change
        try:
            with patch("app.services.server_scores.prefetch"), patch(
                "app.semantic.enabled",return_value=True
            ), patch("app.semantic.index_report",return_value=True), patch(
                "app.semantic.duplicates",return_value={"state":"ready","matches":[{"id":99}]}
            ), patch("app.services.server_scores.predict", side_effect=[
                result, RuntimeError("transient"), dict(result, label="a flooded street or submerged buildings")
            ]) as predict:
                worker.start()
                for _ in range(100):
                    with SessionLocal() as db:
                        job = db.scalar(select(AIJob))
                        if job.status == "completed":
                            report = db.get(Report, job.report_id)
                            self.assertEqual(set(report.browser_analysis), {"text", "photo", "triage"})
                            self.assertEqual(report.browser_analysis["triage"]["priority"],"Soon")
                            self.assertEqual(report.browser_analysis["triage"]["duplicates"],[99])
                            self.assertFalse(report.verified)
                            self.assertEqual(job.attempts, 2)
                            break
                    time.sleep(0.05)
                else:
                    self.fail("Job did not complete")
                self.assertEqual([call.args[0] for call in predict.call_args_list], ["text", "photo", "photo"])
        finally:
            worker.stop()
            worker.on_change = None
            worker.process_report = main.process_report
            worker.start()

    @patch.dict(os.environ, {"MANUAL_REVIEW_ONLY":"true","SERVER_SCORES":"true","VECTOR_SEARCH":"true"})
    def test_rescue_and_partial_failure(self):
        main.app.state.ai_job_worker.stop()
        self.register("workflowuser")
        headers = self.auth(self.login("workflowuser"))
        result = self.client.post("/api/auth/citizen/posts",headers=headers,
            data={"description":"People trapped on roof","latitude":19,"longitude":72})
        self.assertEqual(result.status_code,202,result.text)
        with SessionLocal() as db:
            rid = db.scalar(select(Report.id))
            before_worker = db.get(Report,rid).browser_analysis["triage"]
            self.assertEqual(before_worker["priority"],"First")
            self.assertEqual(before_worker["check"],"pending")
        with patch("app.services.triage.score_report",side_effect=RuntimeError()), patch(
            "app.semantic.index_report",side_effect=RuntimeError()), patch("app.semantic.duplicates") as check:
            self.assertFalse(main.process_free_job(rid,None))
            check.assert_not_called()
        with SessionLocal() as db:
            row = db.get(Report,rid)
            self.assertFalse(row.verified)
            self.assertEqual(row.browser_analysis["triage"]["priority"],"First")
            self.assertEqual(row.browser_analysis["triage"]["check"],"unavailable")
        with patch("app.services.server_scores.predict",return_value={"label":"an unrelated topic","score":.91}), patch(
            "app.semantic.index_report",return_value=True), patch("app.semantic.duplicates",return_value={"state":"ready","matches":[]}):
            self.assertTrue(main.process_free_job(rid,None))
            self.assertTrue(main.process_free_job(rid,None))
        with SessionLocal() as db:
            row = db.get(Report,rid)
            self.assertEqual(row.browser_analysis["triage"]["priority"],"First")
            self.assertEqual(row.browser_analysis["triage"]["check"],"ready")
            self.assertFalse(row.verified)

    def test_independent_login_sessions(self):
        import jwt
        from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
        key = Ed25519PrivateKey.generate()
        uid = self.register("fastlogin").json()["user_id"]
        def issue(**overrides):
            claims = dict(iss="bluesignal-login-v1", aud="bluesignal-api",
                          iat=int(time.time()), exp=int(time.time()) + 600,
                          sub=str(uid), username="fastlogin", role="citizen")
            return jwt.encode({**claims, **overrides}, key, algorithm="EdDSA")
        path = "/api/auth/citizen/posts"
        with patch("app.security.LOGIN_PUBLIC",key.public_key()):
            self.assertEqual(self.client.get(path,headers=self.auth(issue())).status_code,200)
            for token in [issue(aud="practice",practice="citizen"),issue(sub="99999"),
                          issue(exp=1),issue(iss="other")]:
                self.assertEqual(self.client.get(path,headers=self.auth(token)).status_code,401)
            self.assertEqual(self.client.get("/api/auth/authority/hotspots",
                             headers=self.auth(issue(role="authority"))).status_code,403)
        self.assertEqual(self.client.get(path,headers=self.auth(issue())).status_code,401)

    def test_private_practice_isolation(self):
        with patch.dict(os.environ, {"PRACTICE_AUTHORITY_NAME":"privatefixture",
                                     "PRACTICE_AUTHORITY_HASH":main.hash_password("testpass123")}):
            self.assertEqual(self.register("privatefixture").status_code,409)
            self.assertEqual(self.client.get("/api/auth/practice").status_code,401)
            token = self.login("privatefixture")
            headers = self.auth(token)
            self.assertEqual(self.client.get("/api/auth/practice", headers=headers).json()["role"],"authority")
            for endpoint in ("/api/auth/authority/hotspots", "/api/posts", "/api/auth/citizen/posts"):
                self.assertEqual(self.client.get(endpoint,headers=headers).status_code,401)
            self.assertEqual(self.client.get("/api/auth/authority/hotspots/stream", headers=headers).status_code, 401)
            self.register("normalcitizen")
            normal = self.auth(self.login("normalcitizen"))
            self.assertEqual(self.client.get("/api/auth/practice",headers=normal).status_code,401)

    def test_semantic_permissions_and_guards(self):
        from app import semantic
        self.register("citizen")
        citizen = self.auth(self.login("citizen"))
        root = "/api/auth/authority"
        self.assertEqual(self.client.post(root+"/semantic",headers=citizen,json={"query":"school"}).status_code,403)
        self.assertEqual(self.client.get(root+"/hotspots/1/duplicates",headers=citizen).status_code,403)
        self.assertTrue(semantic.possible(.80,300,120))
        self.assertFalse(semantic.possible(.90,301,10))
        self.assertFalse(semantic.possible(.90,2,121))
        self.assertFalse(semantic.possible(.1,10,10))
        self.assertAlmostEqual(semantic.distance(0,0,.001,0),111.195,places=2)
        with patch.dict(os.environ, {"LOCAL_AI_ONLY":"true","GEMINI_FREE_ONLY_CONFIRMED":"true",
                                    "GEMINI_API_KEY":"fake"}):
            self.assertEqual(main.ai_fallback.providers(),[])

    def test_hotspot_digest_compares_nearby_report_windows(self):
        self.assertEqual(self.register("digestcitizen").status_code, 201)
        self.assertEqual(self.register(
            "digestauthority", "authority", authority_registration_token="test-authority-invitation",
        ).status_code, 201)
        citizen = self.auth(self.login("digestcitizen"))
        authority = self.auth(self.login("digestauthority"))
        now = datetime.now(timezone.utc) - timedelta(minutes=1)
        with SessionLocal() as db:
            user_id = db.scalar(select(User.id).where(User.username == "digestcitizen"))

            def report(title, lat, hours, label="Urban Flooding", verified=False):
                post = main.create_post(db, user_id, title, "Water reported.", None, lat, 72.87, "Test area")
                entry = main.create_report(
                    db, post, user_id, "Urgent Panic", label, 0.9, "Example summary.", lat, 72.87, "Test area",
                )
                entry.created_at = now - timedelta(hours=hours)
                entry.verified = verified
                return entry.id

            anchor = report("Bridge", 19.076, 1, verified=True)
            nearby = report("Station", 19.080, 2, "Flash Flood")
            report("Yesterday", 19.076, 25)
            report("Old", 19.076, 49)
            report("Distant", 19.2, 1)
            report("Outside radius", 19.0858, 1)
            missing = report("Unmapped", None, 1)
            quiet = report("Quiet area", 20.0, 55)
            db.commit()

        url = f"/api/auth/authority/hotspots/{anchor}/digest"
        self.assertIn(self.client.get(url).status_code, (401, 403))
        self.assertEqual(self.client.get(url, headers=citizen).status_code, 403)
        response = self.client.get(url, headers=authority)
        self.assertEqual(response.status_code, 200, response.text)
        data = response.json()
        self.assertEqual((data["current_count"], data["previous_count"], data["change"]), (2, 1, 1))
        self.assertEqual(data["verified_count"], 1)
        self.assertEqual(data["urgency_counts"], {"Urgent Panic": 2})
        self.assertTrue(data["mixed_flood_labels"])
        self.assertEqual([source["report_id"] for source in data["sources"]], [anchor, nearby])
        self.assertEqual(self.client.get(
            f"/api/auth/authority/hotspots/{missing}/digest", headers=authority,
        ).status_code, 422)
        self.assertEqual(self.client.get(
            "/api/auth/authority/hotspots/99999/digest", headers=authority,
        ).status_code, 404)
        empty = self.client.get(f"/api/auth/authority/hotspots/{quiet}/digest", headers=authority)
        self.assertEqual(empty.status_code, 200)
        self.assertEqual(empty.json()["sources"], [])

    def create_report(self, token: str) -> tuple[dict, str]:
        png = base64.b64decode(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jX2sAAAAASUVORK5CYII="
        )
        with (
            patch.object(
                main.classification_service,
                "classify_urgency",
                return_value=ClassificationResult("Urgent Panic", 0.97),
            ),
            patch.object(
                main.classification_service,
                "classify_flood_type",
                return_value=ClassificationResult("Urban Flooding", 0.91),
            ),
            patch.object(
                main.classification_service,
                "classify_image",
                return_value=ImageClassificationResult("Urban Flooding", 0.9, "flood"),
            ),
            patch.object(main, "generate_summary", return_value="Flooding reported."),
        ):
            response = self.client.post(
                "/api/auth/citizen/posts",
                headers=self.auth(token),
                data={
                    "title": "Flooded street",
                    "description": "Water is rising near the bridge.",
                    "latitude": "19.076",
                    "longitude": "72.8777",
                    "location_name": "Mumbai",
                },
                files={"image": ("flood.png", png, "image/png")},
            )
            self.assertEqual(response.status_code, 202, response.text)
            self.assertEqual(response.json()["status"], "processing")
            deadline = time.monotonic() + 10
            job_status = None
            while time.monotonic() < deadline:
                with SessionLocal() as db:
                    job = db.scalar(
                        select(AIJob).where(
                            AIJob.report_id == response.json()["report_id"]
                        )
                    )
                    job_status = job.status if job else None
                if job_status in {"completed", "failed"}:
                    break
                time.sleep(0.01)
            self.assertEqual(job_status, "completed", "AI job did not finish")
        return response.json(), token

    def test_local_notifications_follow_commit_only(self):
        with patch.dict(os.environ, {"SINGLE_WORKER_STREAMS": "true"}), patch.object(main, "publish") as send:
            with SessionLocal() as db:
                main.queue_stream_change(db)
                send.assert_not_called()
                db.commit()
                self.assertEqual(send.call_count, 2)
            with SessionLocal() as db:
                main.queue_stream_change(db)
                db.rollback()
                self.assertEqual(send.call_count, 2)
        self.assertEqual(self.client.get("/healthz").json(), {"status": "ok"})

    def test_health_and_test_endpoints(self):
        health = self.client.get("/api/health")
        self.assertEqual(health.status_code, 200)
        self.assertEqual(health.json()["status"], "success")
        self.assertEqual(self.client.get("/api/test").json()["status"], "success")

    def test_registration_login_and_validation(self):
        self.assertEqual(self.register("citizen1").status_code, 201)
        duplicate = self.register("citizen1")
        self.assertEqual(duplicate.status_code, 409)
        self.assertEqual(duplicate.json()["error"], "Username already exists")
        self.assertEqual(
            self.client.post(
                "/api/auth/login",
                json={"username": "citizen1", "password": "wrong-password"},
            ).status_code,
            401,
        )
        self.assertEqual(self.login("citizen1") != "", True)
        self.assertEqual(
            self.client.post(
                "/api/auth/register",
                json={
                    "username": "invalid-role",
                    "email": "invalid-role@example.com",
                    "password": "testpass123",
                    "role": "admin",
                },
            ).status_code,
            400,
        )
        self.assertEqual(
            self.client.post(
                "/api/auth/register",
                json={
                    "username": "bad-email",
                    "email": "not-an-email",
                    "password": "testpass123",
                },
            ).status_code,
            422,
        )

    def test_authority_registration_requires_invitation(self):
        self.assertEqual(self.register("authority1", role="authority").status_code, 403)
        invited = self.register(
            "authority1",
            role="authority",
            authority_registration_token="test-authority-invitation",
        )
        self.assertEqual(invited.status_code, 201, invited.text)
        token = self.login("authority1")
        self.assertEqual(
            self.client.get(
                "/api/auth/authority/hotspots",
                headers=self.auth(token),
            ).status_code,
            200,
        )

    def test_citizen_report_feed_votes_profiles_and_exports(self):
        self.register("citizen1")
        token = self.login("citizen1")
        self.assertEqual(
            self.client.get(
                "/api/auth/citizen/posts",
                headers=self.auth(token),
            ).json()["posts"],
            [],
        )

        report_response, _ = self.create_report(token)
        post_id = report_response["post_id"]
        report_id = report_response["report_id"]
        self.assertIsNone(report_response["image_classification"])
        own_posts = self.client.get(
            "/api/auth/citizen/posts",
            headers=self.auth(token),
        ).json()["posts"]
        self.assertEqual(own_posts[0]["status"], "pending_review")
        photo_url = own_posts[0]["media_url"]
        self.assertEqual(photo_url, f"/api/posts/{post_id}/photo")
        self.assertEqual(self.client.get(photo_url).status_code, 401)
        photo = self.client.get(photo_url, headers=self.auth(token))
        self.assertEqual(photo.headers["content-type"], "image/png")
        self.assertTrue(photo.content.startswith(b"\x89PNG"))

        feed = self.client.get("/api/posts", headers=self.auth(token))
        self.assertEqual(feed.status_code, 200)
        self.assertEqual(feed.json()["posts"][0]["id"], post_id)
        self.assertEqual(feed.json()["posts"][0]["upvotes"], 0)
        self.assertEqual(
            self.client.post(
                f"/api/posts/{post_id}/vote",
                headers=self.auth(token),
                json={"vote_type": "up"},
            ).status_code,
            400,
        )

        self.register("citizen2")
        second_token = self.login("citizen2")
        for vote_type in ("up", "down"):
            vote = self.client.post(
                f"/api/posts/{post_id}/vote",
                headers=self.auth(second_token),
                json={"vote_type": vote_type},
            )
            self.assertEqual(vote.status_code, 200, vote.text)
        self.assertEqual(
            self.client.post(
                f"/api/posts/{post_id}/vote",
                headers=self.auth(second_token),
                json={"vote_type": "invalid"},
            ).status_code,
            400,
        )
        updated_feed = self.client.get(
            "/api/posts",
            headers=self.auth(second_token),
        ).json()["posts"]
        self.assertEqual(updated_feed[0]["upvotes"], 0)
        self.assertEqual(updated_feed[0]["downvotes"], 1)

        profile = self.client.get(
            "/api/users/citizen1",
            headers=self.auth(second_token),
        )
        self.assertEqual(profile.status_code, 200)
        self.assertEqual(profile.json()["user"]["posts"][0]["id"], post_id)
        self.assertEqual(
            self.client.get(
                "/api/users/99999",
                headers=self.auth(second_token),
            ).status_code,
            404,
        )
        self.assertEqual(report_id > 0, True)

        self.register(
            "authority1",
            role="authority",
            authority_registration_token="test-authority-invitation",
        )
        authority_token = self.login("authority1")
        hotspots = self.client.get(
            "/api/auth/authority/hotspots",
            headers=self.auth(authority_token),
        )
        self.assertEqual(hotspots.status_code, 200)
        self.assertEqual(hotspots.json()["hotspots"][0]["id"], report_id)
        self.assertEqual(
            hotspots.json()["hotspots"][0]["image_classification"]["type"],
            "Urban Flooding",
        )
        url = f"/api/auth/authority/hotspots/{report_id}/verify"
        self.assertEqual(self.client.post(url, headers=self.auth(token)).status_code, 403)
        first = self.client.post(url, headers=self.auth(authority_token))
        self.assertEqual(first.status_code, 200, first.text)
        self.assertTrue(first.json()["verified"])
        again = self.client.post(url, headers=self.auth(authority_token))
        self.assertEqual(again.json(), first.json())
        with SessionLocal() as db:
            self.assertIsNotNone(db.get(Report, report_id).verified_by)
            self.assertEqual(db.get(Post, post_id).status, "verified")
        self.assertEqual(self.client.get("/api/auth/authority/reports/export", headers=self.auth(token)).status_code, 403)
        json_export = self.client.get(
            "/api/auth/authority/reports/export?format=json", headers=self.auth(authority_token)
        )
        self.assertEqual(json_export.status_code, 200)
        self.assertEqual(json_export.headers["cache-control"], "private, no-store")
        self.assertEqual(json_export.headers["x-content-type-options"], "nosniff")
        self.assertEqual(json.loads(json_export.text)[0]["report_id"], report_id)
        csv_export = self.client.get(
            "/api/auth/authority/reports/export?format=csv", headers=self.auth(authority_token)
        )
        self.assertEqual(csv_export.status_code, 200)
        self.assertIn("report_id,post_id,title", csv_export.text)
        self.assertEqual(
            main.csv_safe_value("=HYPERLINK(\"https://example.com\")"),
            "'=HYPERLINK(\"https://example.com\")",
        )

    def test_manual_review_mode_and_late_inference_do_not_override_authority(self):
        self.register("reporter")
        self.register("reviewer", "authority", authority_registration_token="test-authority-invitation")
        citizen = self.auth(self.login("reporter"))
        authority = self.auth(self.login("reviewer"))
        with patch.dict(os.environ, {"MANUAL_REVIEW_ONLY": "true"}):
            response = self.client.post("/api/auth/citizen/posts", headers=citizen,
                                        json={"description": "Rain", "latitude": 19, "longitude": 72})
        self.assertEqual(response.json()["status"], "pending_review")
        report_id = response.json()["report_id"]
        with SessionLocal() as db:
            self.assertIsNone(db.scalar(select(AIJob).where(AIJob.report_id == report_id)))
        verified = self.client.post(f"/api/auth/authority/hotspots/{report_id}/verify", headers=authority)
        self.assertEqual(verified.status_code, 200)
        with patch.object(main.classification_service, "classify_urgency", side_effect=RuntimeError("Unavailable")):
            self.assertFalse(main.process_report(report_id, None))
        row = self.client.get("/api/auth/authority/hotspots", headers=authority).json()["hotspots"][0]
        self.assertTrue(row["verified"])
        self.assertEqual(row["status"], "verified")
        self.assertFalse(row["can_verify"])

    def test_report_creation_returns_while_ai_inference_is_running(self):
        self.register("citizen1")
        token = self.login("citizen1")
        inference_started = threading.Event()
        release_inference = threading.Event()
        request_finished = threading.Event()
        responses = []
        request_errors = []

        def delayed_classification(text: str) -> ClassificationResult:
            inference_started.set()
            if not release_inference.wait(timeout=5):
                raise TimeoutError("Test did not release background inference")
            return ClassificationResult("Urgent Panic", 0.97)

        def submit_report() -> None:
            try:
                responses.append(
                    self.client.post(
                        "/api/auth/citizen/posts",
                        headers=self.auth(token),
                        json={
                            "title": "Flooded street",
                            "description": "Water is rising near the bridge.",
                        },
                    )
                )
            except Exception as exc:
                request_errors.append(exc)
            finally:
                request_finished.set()

        with (
            patch.object(
                main.classification_service,
                "classify_urgency",
                side_effect=delayed_classification,
            ),
            patch.object(
                main.classification_service,
                "classify_flood_type",
                return_value=ClassificationResult("Urban Flooding", 0.91),
            ),
            patch.object(main, "generate_summary", return_value="Flooding reported."),
        ):
            request_thread = threading.Thread(target=submit_report)
            request_thread.start()
            try:
                self.assertTrue(inference_started.wait(timeout=5))
                self.assertTrue(
                    request_finished.wait(timeout=1),
                    "Report creation waited for AI inference",
                )
                request_thread.join(timeout=5)
                self.assertFalse(request_errors, request_errors)
                self.assertEqual(responses[0].status_code, 202, responses[0].text)
                self.assertEqual(responses[0].json()["status"], "processing")
            finally:
                release_inference.set()
                request_thread.join(timeout=5)

            deadline = time.monotonic() + 5
            job_status = None
            while time.monotonic() < deadline:
                with SessionLocal() as db:
                    job = db.scalar(
                        select(AIJob).where(
                            AIJob.report_id == responses[0].json()["report_id"]
                        )
                    )
                    job_status = job.status if job else None
                if job_status in {"completed", "failed"}:
                    break
                time.sleep(0.01)
            self.assertEqual(job_status, "completed", "Background AI job did not finish")

    def test_ai_failure_marks_report_for_manual_review(self):
        self.register("citizen1")
        token = self.login("citizen1")
        with patch.object(
            main.classification_service,
            "classify_urgency",
            side_effect=RuntimeError("AI model unavailable"),
        ):
            response = self.client.post(
                "/api/auth/citizen/posts",
                headers=self.auth(token),
                json={
                    "title": "Flooded street",
                    "description": "Water is rising near the bridge.",
                },
            )
            self.assertEqual(response.status_code, 202, response.text)

            deadline = time.monotonic() + 5
            job_status = None
            while time.monotonic() < deadline:
                with SessionLocal() as db:
                    job = db.scalar(
                        select(AIJob).where(
                            AIJob.report_id == response.json()["report_id"]
                        )
                    )
                    job_status = job.status if job else None
                if job_status in {"completed", "failed"}:
                    break
                time.sleep(0.01)

        self.assertEqual(job_status, "failed", "Failed AI job was not marked failed")
        with SessionLocal() as db:
            post = db.get(Post, response.json()["post_id"])
            report = db.get(Report, response.json()["report_id"])
            self.assertEqual(post.status, "processing_failed")
            self.assertFalse(report.verified)
            self.assertIn("manually", report.ai_summary)

    def test_classification_endpoints_validate_and_return_results(self):
        with (
            patch.object(
                main.classification_service,
                "classify_urgency",
                return_value=ClassificationResult("Urgent Panic", 0.8),
            ),
            patch.object(
                main.classification_service,
                "classify_flood_type",
                return_value=ClassificationResult("Urban Flooding", 0.9),
            ),
            patch.object(
                main.classification_service,
                "classify_image",
                return_value=ImageClassificationResult("Urban Flooding", 0.9, "flood"),
            ),
        ):
            text_result = self.client.post(
                "/api/classify/text",
                json={"text": "Flood water is rising"},
            )
            self.assertEqual(text_result.status_code, 200)
            self.assertEqual(
                text_result.json()["data"]["urgency_classification"]["class_name"],
                "Urgent Panic",
            )
            self.assertEqual(
                self.client.post(
                    "/api/classify/image",
                    json={"image_path": "/etc/passwd"},
                ).status_code,
                400,
            )
            image_path = main.UPLOAD_FOLDER / "test-image.png"
            image_path.write_bytes(b"test")
            image_result = self.client.post(
                "/api/classify/image",
                json={"image_path": str(image_path)},
            )
            self.assertEqual(image_result.status_code, 200, image_result.text)

    def test_report_upload_rejects_invalid_coordinates_and_image_signatures(self):
        self.register("citizen1")
        token = self.login("citizen1")
        invalid_coordinates = self.client.post(
            "/api/auth/citizen/posts",
            headers=self.auth(token),
            json={"title": "Out of range", "latitude": 91, "longitude": 20},
        )
        self.assertEqual(invalid_coordinates.status_code, 422)

        invalid_image = self.client.post(
            "/api/auth/citizen/posts",
            headers=self.auth(token),
            data={"title": "Invalid image", "description": "Flood report"},
            files={"image": ("flood.png", b"not an image", "image/png")},
        )
        self.assertEqual(invalid_image.status_code, 400)
        self.assertEqual(
            self.client.get(
                "/api/auth/citizen/posts",
                headers=self.auth(token),
            ).json()["posts"],
            [],
        )

    def test_sse_streams_send_authorized_initial_snapshots(self):
        self.register("citizen1")
        citizen_token = self.login("citizen1")
        with self.client.stream(
            "GET",
            "/api/posts/stream", headers=self.auth(citizen_token),
        ) as response:
            self.assertEqual(response.status_code, 200)
            first_line = next(response.iter_lines())
            self.assertTrue(first_line.startswith("data: "))
            self.assertEqual(json.loads(first_line[6:]), {"type": "snapshot", "data": []})

        self.assertEqual(
            self.client.get("/api/posts/stream").status_code,
            401,
        )

        self.register(
            "authority1",
            role="authority",
            authority_registration_token="test-authority-invitation",
        )
        authority_token = self.login("authority1")
        with self.client.stream(
            "GET",
            "/api/auth/authority/hotspots/stream", headers=self.auth(authority_token),
        ) as response:
            self.assertEqual(response.status_code, 200)
            first_line = next(response.iter_lines())
            self.assertEqual(
                json.loads(first_line[6:]),
                {"type": "snapshot", "data": []},
            )

    def test_classification_unavailable_is_reported_as_service_unavailable(self):
        with patch.object(
            main.classification_service,
            "classify_urgency",
            side_effect=main.ClassificationUnavailableError("not loaded"),
        ):
            response = self.client.post(
                "/api/classify/text",
                json={"text": "flood"},
            )
        self.assertEqual(response.status_code, 503)
        self.assertEqual(
            response.json(),
            {"error": "AI classification is temporarily unavailable"},
        )


    def test_spatial_filter_access(self):
        path = "/api/auth/authority/clusters"
        self.register("visitor")
        self.register("mapper", "authority", authority_registration_token="test-authority-invitation")
        def call(user, ids):
            return self.client.post(path, headers=self.auth(self.login(user)), json={"ids": ids})
        self.assertEqual(call("visitor", [1,2,3]).status_code, 403)
        self.assertEqual(call("mapper", list(range(1,502))).status_code, 422)
        self.assertEqual(call("mapper", [1,2,3]).status_code, 503)

if __name__ == "__main__":
    unittest.main()
