"""Temporary loopback PostgreSQL and API. Never targets existing databases."""
import concurrent.futures
import json
import os
from pathlib import Path
import secrets
import socket
import subprocess
import sys
import tempfile
import threading
import time
import requests
import psycopg

here = Path(__file__).resolve().parent
pg = Path(os.environ.get("PGBIN", "C:/Program Files/PostgreSQL/18/bin"))
base = 'http://127.0.0.1:18421'
flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
options = dict(creationflags=flags, check=True)
password = secrets.token_hex(24)
auth = secrets.token_hex(24)


def load(token):
    local = threading.local()
    def request(i):
        if not hasattr(local, 'session'):
            local.session = requests.Session()
        endpoint = 'citizen/posts' if i % 2 else 'authority/hotspots'
        started = time.perf_counter()
        try:
            response = local.session.get(base+'/api/auth/'+endpoint,
                headers={'Authorization':'Bearer '+token[i%2]}, timeout=15)
            status = response.status_code
            if status == 200:
                assert len(next(iter(response.json().values()))) == 50
        except requests.RequestException:
            status = 0
        return [endpoint, status, round((time.perf_counter()-started)*1000, 3)]
    results = []
    for concurrency in [1,5,10,20]:
        with concurrent.futures.ThreadPoolExecutor(concurrency) as pool:
            list(pool.map(request,range(2*concurrency)))
            t = time.perf_counter()
            calls = list(pool.map(request,range(500)))
            results.append(dict(concurrency=concurrency,seconds=time.perf_counter()-t,calls=calls))
    return results


def run(tmp, dsn):
    env = dict(os.environ, DATABASE_URL=dsn, SECRET_KEY=secrets.token_hex(32),
        AUTHORITY_REGISTRATION_TOKEN=auth, SINGLE_WORKER_STREAMS='true', SERVER_SCORES='false',
        RENDER='false', MANUAL_REVIEW_ONLY='true', APP_ENV='test', LOAD_AI_MODELS='false',
        DB_POOL_SIZE='3', DB_MAX_OVERFLOW='2', VAPID_PRIVATE_KEY='', UPLOAD_FOLDER=str(tmp/'uploads'),
        CORS_ORIGINS='http://127.0.0.1:14191')
    backend = here.parent/'backend'
    subprocess.run([sys.executable,'-m','alembic','upgrade','head'],cwd=backend,env=env,**options)
    api = subprocess.Popen([sys.executable,'-m','uvicorn','app.main:app','--host','127.0.0.1',
        '--port','18421','--no-access-log'],cwd=backend,env=env,creationflags=flags)
    try:
        for _ in range(100):
            if api.poll() is not None:
                raise RuntimeError('API startup failed')
            try:
                if requests.get(base+'/api/health',timeout=1).json()['database']=='postgresql':
                    break
            except requests.RequestException:
                time.sleep(.1)
        else:
            raise RuntimeError('API not ready')
        tokens = []
        for role in ['authority','citizen']:
            login = dict(username=role+'test',password=password)
            requests.post(base+'/api/auth/register',json=dict(**login,role=role,email=role+'@example.org',
                full_name='Local Test',authority_registration_token=auth)).raise_for_status()
            tokens.append(requests.post(base+'/api/auth/login',json=login).json()['token'])
        if len(sys.argv)==2 and sys.argv[1] in ('before','after'):
            from phase6 import measure
            result = measure(dsn,base,tokens)
            (here/('phase6-'+sys.argv[1]+'.json')).write_text(json.dumps(result,indent=2))
            print(result)
            return
        subprocess.run(['node',str(here/'outbox.cjs')],env=dict(os.environ,LOCAL_PASSWORD=password,
            REVIEW_TOKEN=tokens[0], LOCAL_DIST=str(tmp/'dist')),**options)
        with psycopg.connect(dsn) as db:
            summary = db.execute("""select count(*), count(distinct p.location_name),
                count(distinct r.id), count(ph.content), count(*) filter(where
                abs(r.latitude - 19.01)<0.00001 and abs(r.longitude - 72.82)<0.00001
                and ph.content_type='image/jpeg' and octet_length(ph.content)>0)
                from posts p left join reports r on r.post_id=p.id
                left join report_photos ph on ph.post_id=p.id""").fetchone()
            version = db.execute('show server_version').fetchone()[0]
        print('Database counts',summary,flush=True)
        assert summary == (50,)*5
        result = dict(postgres=version,counts=summary,runs=load(tokens))
        (here/'api.json').write_text(json.dumps(result,indent=1)+'\n')
    finally:
        # The venv launcher can have a Python child on Windows.
        import psutil
        if api.poll() is None:
            for child in psutil.Process(api.pid).children(recursive=True):
                child.terminate()
            api.terminate()
            api.wait(timeout=15)


if __name__=='__main__':
    with tempfile.TemporaryDirectory(prefix='blue-local-') as directory:
        tmp = Path(directory)
        cluster = tmp/'cluster'
        pwfile = tmp/'pw'
        pwfile.write_text(password+'\n')
        with socket.socket() as check:
            check.bind(('127.0.0.1',18421))
        with socket.socket() as check:
            check.bind(('127.0.0.1',0))
            port = check.getsockname()[1]
        subprocess.run([pg/'initdb','-D',cluster,'-U','tester','--pwfile',pwfile,
            '-A','scram-sha-256','-E','UTF8','--locale=C'],stdout=subprocess.DEVNULL,**options)
        subprocess.run([pg/'pg_ctl','-D',cluster,'-l',tmp/'pg.log','-o',f'-h 127.0.0.1 -p {port}',
                        '-w','start'],**options)
        try:
            run(tmp,f'postgresql://tester:{password}@127.0.0.1:{port}/postgres')
        finally:
            subprocess.run([pg/'pg_ctl','-D',cluster,'-m','fast','-w','stop'],**options)
