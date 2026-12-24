"""Run from backend/ with an empty, disposable loopback database after alembic upgrade head."""
import json
import os
import secrets
import sys
import time
from pathlib import Path

from sqlalchemy.engine import make_url

url = make_url(os.environ['DATABASE_URL'])
if url.host != '127.0.0.1' or not url.database.startswith('bs_feedback_test_') or url.query:
    raise SystemExit("Use a dedicated local test database")
os.environ.update(SECRET_KEY=secrets.token_hex(32), AUTHORITY_REGISTRATION_TOKEN=secrets.token_hex(20),
                  SINGLE_WORKER_STREAMS='true', MANUAL_REVIEW_ONLY='true', SERVER_SCORES='false',
                  MIGRATE_ON_START='0')
sys.path.insert(0, str(Path.cwd()))
from fastapi.testclient import TestClient
from app.main import app, BROWSER_MODELS, User, Post, Report, SessionLocal
from sqlalchemy import select

def account(role):
    login = dict(username=role, password=secrets.token_hex(20))
    body = dict(**login, role=role, email=role+'@example.com',
                authority_registration_token=os.environ['AUTHORITY_REGISTRATION_TOKEN'])
    assert client.post('/api/auth/register', json=body).status_code == 201
    return {'Authorization':'Bearer '+client.post('/api/auth/login', json=login).json()['token']}

with SessionLocal() as db:
    if db.scalar(select(User.id).limit(1)) is not None:
        raise SystemExit("Database must be empty")
with TestClient(app) as client:
    auth = account('authority')
    citizen = account('citizen')
    tests = []
    stamp = '2026-01-01T12:00:00Z'
    with SessionLocal() as db:
        uid = db.scalar(select(User.id).where(User.username=='citizen'))
        for i in range(20):
            post = Post(user_id=uid, title='Fixture', description='Synthetic', media_url='/fixture.jpg')
            db.add(post)
            db.flush()
            scores = {k:dict(label=sorted(labels)[0], model=m, analyzed_at=stamp, score=.81)
                      for k,(m,labels) in BROWSER_MODELS.items()}
            row = Report(post_id=post.id, user_id=uid, browser_analysis=scores)
            db.add(row)
            db.flush()
            for k,(m,labels) in BROWSER_MODELS.items():
                pred, label = sorted(labels)[:2]
                tests.append((f'/api/auth/authority/hotspots/{row.id}/reviews/{k}',
                              dict(revision=0, prediction=pred, label=label, model=m,
                                   analyzed_at=stamp, reason='context')))
        db.commit()
    timings = []
    for path, body in tests:
        assert client.put(path, headers=citizen, json=body).status_code == 403
        start = time.perf_counter()
        assert client.put(path, headers=auth, json=body).status_code == 200
        timings.append((time.perf_counter()-start)*1000)
        assert client.put(path, headers=auth, json=body).status_code == 409
    rejected = retained = 0
    for path,body in tests:
        edit = dict(body, revision=1, label=body['prediction'], reason=None)
        stale = client.put(path, headers=auth, json=dict(edit, analyzed_at='obsolete'))
        assert stale.status_code in (200,409)
        if stale.status_code == 409:
            rejected += 1
            assert client.put(path, headers=auth, json=edit).status_code == 200
        result = client.get(path, headers=auth)
        if result.status_code == 200:
            history = result.json()['items']
            assert [r['revision'] for r in history] == [2,1]
            assert history[1]['reason']=='context' and history[0]['label']==body['prediction']
            retained += 1
        else:
            assert result.status_code == 405
    with SessionLocal() as db:
        for row in db.scalars(select(Report)):
            assert not row.verified
            for k,(_,labels) in BROWSER_MODELS.items():
                assert row.browser_analysis[k]['label']==sorted(labels)[0]
                assert row.browser_analysis['reviews'][k]['revision']==2
    timings.sort()
    print(json.dumps(dict(writes=len(timings),citizen_denied=40,stale_revision_denied=40,
                          stale_prediction_denied=rejected,full_history=retained,
                          median_ms=round(timings[19],2),p95_ms=round(timings[37],2))))
    if '--baseline' not in sys.argv:
        assert rejected==retained==40
