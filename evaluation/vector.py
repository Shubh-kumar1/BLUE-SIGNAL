"""Offline MiniLM and pgvector evaluation on synthetic multilingual incident pairs."""
from pathlib import Path
import sys, json, os, re, subprocess, time

here = Path(__file__).resolve().parent
sys.path.insert(0,str(here.parent/'backend'))
os.environ['DATABASE_URL']='sqlite:///unused.db'
from app import semantic
from app.services.embed import encode

data=json.loads((here/'retrieval.json').read_text(encoding='utf8'))
docs=[r[0] for r in data]
queries=[q for r in data for q in r[1:]]
t=time.perf_counter()
vectors=encode(docs+queries)
elapsed=time.perf_counter()-t
responses=json.loads(subprocess.check_output(['node',here/'vector.cjs'],input=json.dumps(
    dict(vectors=vectors,n=len(docs),sql=semantic.SEARCH)).encode()))
def tokens(s):
    return set(re.findall(r'\w+',s.lower()))-set('at by a in have has on with the of to is are and'.split())
def jaccard(a,b):
    a,b=tokens(a),tokens(b)
    return len(a&b)/max(1,len(a|b))
records=[]
for i,q in enumerate(queries):
    target=i//3
    ranks=responses[i]['rows']
    assert len(ranks)==len(docs)
    matches=[row['id'] for row in ranks if row['similarity']>=.28]
    exact=[j for j,d in enumerate(docs) if q.lower() in d.lower()]
    words=sorted([j for j,d in enumerate(docs) if jaccard(q,d)>0],key=lambda j:-jaccard(q,docs[j]))
    def rank(ids):
        return ids.index(target)+1 if target in ids else None
    records.append(dict(query=i,language=['English','Hindi','Hinglish'][i%3],
                        exact=rank(exact),words=rank(words),semantic=rank(matches),
                        query_ms=round(responses[i]['ms'],3)))
pairs=[]
for i,row in enumerate(data):
    # Sample duplicate paraphrases, nearby other events, identical but distant or stale events.
    for j in range(3):
        for scenario,other,m,minutes in [('same',i,100,35),('other',(i+1+j)%len(data),100,35),
                                         ('distant',i,1500,35),('stale',i,100,230)]:
            k=i*3+j
            sim=next(r['similarity'] for r in responses[k]['rows'] if r['id']==other)
            if scenario in ('distant','stale'):
                sim=1.0
            pairs.append(dict(query=k,case=scenario,similarity=round(sim,5),
                              predicted=semantic.possible(sim,m,minutes)))
def counts(method,subset):
    return [sum(bool(r[method]) and r[method]<=limit for r in subset) for limit in (1,3)]
def stats(predict,begin=0):
    tp,fp,fn,tn=[sum((r['case']=='same')==truth and predict(r)==pos for r in pairs if r['query']>=begin)
                 for truth,pos in [(True,True),(False,True),(True,False),(False,False)]]
    return dict(tp=tp,fp=fp,fn=fn,tn=tn,f1=round(200*tp/(2*tp+fp+fn),2))
summary=dict(retrieval={lang:{m:counts(m,[r for r in records if lang in ('All',r['language'])])
                             for m in ['exact','words','semantic']} for lang in ['All','English','Hindi','Hinglish']},
             duplicates=dict(semantic_only=stats(lambda r:r['similarity']>=.45),
                             geo_time_only=stats(lambda r:r['case'] in ('same','other')),
                             combined=stats(lambda r:r['predicted'])),last_7_topics=stats(lambda r:r['predicted'],24),encode_seconds=round(elapsed,3))
print(summary)
(here/'vector-results.json').write_text(json.dumps(dict(summary=summary,records=records,pairs=pairs),indent=1)+'\n')
