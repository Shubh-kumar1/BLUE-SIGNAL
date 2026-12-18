"""Run real local model subprocesses in a temporary store without production credentials."""
import io, json, os, sys, tempfile, time, statistics
from pathlib import Path
from datetime import datetime, timedelta
from PIL import Image
from sqlalchemy import event, text
import atexit

root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'backend'))
packaged = '--packaged' in sys.argv
download = '--download' in sys.argv
if download:
    if packaged or 'AI_CACHE_DIR' not in os.environ or any(Path(os.environ['AI_CACHE_DIR']).iterdir()):
        raise ValueError('Use --download with a separate empty AI_CACHE_DIR')
    os.environ.pop('BLUESIGNAL_PACKAGED', None)
    os.environ['SERVER_SCORES']='true'
if packaged:
    from bluesignal_weights import require_bundle, FILES
    bundle = require_bundle()
    os.environ.update(BLUESIGNAL_PACKAGED='1', AI_CACHE_DIR=str(bundle), SERVER_SCORES='true')
tmp=tempfile.TemporaryDirectory()
os.environ.update(DATABASE_URL=f"sqlite:///{tmp.name}/qa.db", VECTOR_SEARCH="true",
                  APP_ENV="test",SECRET_KEY="local-test-only-secret-for-workflow-tests")
from app.database import Base, SessionLocal, engine
atexit.register(engine.dispose)
from app.models import user, vote
from app.models.report import Report
from app.models.photo import ReportPhoto
from app.models.post import Post
from app.services import triage
from app import semantic

# Keep production filters, substitute dot product of unit vectors for pgvector.
@event.listens_for(engine,'connect')
def dot(conn,_):
    conn.create_function('dot',2,lambda a,b:sum(x*y for x,y in zip(json.loads(a),json.loads(b))))

@event.listens_for(engine,'before_cursor_execute',retval=True)
def adapt(conn,cursor,sql,params,ctx,many):
    return sql.replace('CAST(? AS vector)','?').replace('1-(v.embedding <=> src.embedding)','dot(v.embedding,src.embedding)'),params

Base.metadata.create_all(engine)
with engine.begin() as db:
    db.execute(text('CREATE TABLE report_vectors(report_id INTEGER PRIMARY KEY,embedding TEXT,model TEXT)'))
photo=io.BytesIO()
Image.new('RGB',(256,256),'gray').save(photo,'JPEG')
cases=[
    ('People trapped on roof. Water is rising.',19,0,[]),
    ('People trapped on roof. Water is rising.',19.0004,5,[1]),
    ('People trapped on roof. Water is rising.',20,10,[]),
    ('People trapped on roof. Water is rising.',19,180,[]),
    ('सड़क पर पानी भरा है',22,200,[]),
    ('Market is dry today',23,210,[])]
def notify(db): pass
results=[]
for i,(body,lat,minutes,expected) in enumerate(cases,1):
    with SessionLocal() as db:
        db.add(Post(id=i,user_id=1,title='Flood report',description=body,status='pending_review'))
        db.add(Report(id=i,post_id=i,user_id=1,latitude=lat,longitude=72,created_at=datetime(2025,1,1)+timedelta(minutes=minutes)))
        if packaged or download or i==1:db.add(ReportPhoto(post_id=i,content_type='image/jpeg',content=photo.getvalue()))
        db.commit()
    start=time.perf_counter()
    assert triage.run_triage(i,notify)
    elapsed=time.perf_counter()-start
    with SessionLocal() as db:
        row=db.get(Report,i)
        scores=row.browser_analysis
        result=scores['triage']
        assert result['duplicates']==expected and not row.verified and 'text' in scores
        if packaged or download or i==1:assert 'photo' in scores
        if i<=4:assert result['priority']=='First'
        results.append(dict(id=i,priority=result['priority'],matches=expected,seconds=round(elapsed,3)))
# Replay to check graph routing and persistence without recomputing cached outputs.
start=time.perf_counter()
for i in range(60):
    assert triage.run_triage(i%len(cases)+1,notify)
with SessionLocal() as db:
    assert db.scalar(text('select count(*) from report_vectors'))==len(cases)
    assert db.scalar(text('select count(*) from reports where verified'))==0
summary=dict(cases=results,replays=60,meanReplayMs=round((time.perf_counter()-start)*1000/60,2),
             medianSeconds=statistics.median(r['seconds'] for r in results))
if packaged:
    summary.update(assetBytes=sum((bundle / f).stat().st_size for f in FILES),
                   mode='packaged, separate subprocesses, synthetic gray JPEG, local SQLite')
if download:
    summary.update(mode='download, separate subprocesses, synthetic gray JPEG, local SQLite')
print(summary)
name = 'download' if download else 'packaged' if packaged else 'workflow'
(root/'evaluation'/f'{name}-results.json').write_text(json.dumps(summary,indent=2)+'\n')
engine.dispose()
tmp.cleanup()
