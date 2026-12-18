"""Offline training only. Data from Open-Meteo ERA5/best match and GloFAS."""
import json, sys
from pathlib import Path
import numpy as np
import xgboost as xgb

root=Path(__file__).resolve().parents[1]
cache=Path(sys.argv[1])
def read(kind):
    return json.loads((cache/f"risk-{kind}.json").read_text())

flow,weather=read('flood'),read('archive')
sites=[]
samples=[]
for idx,name,lat,lon in [(0,'Varanasi',25.31,83.02),(1,'Patna',25.63,85.14),(3,'Kalyan',19.26,73.13)]:
    f,w=flow[idx]['daily'],weather[idx]['daily']
    dates=f['time']
    assert dates==w['time'] and dates[0]=='2000-01-01' and dates[-1]=='2024-12-31'
    q=np.array(f['river_discharge'],float)
    p=np.array(w['precipitation_sum'],float)
    assert np.isfinite(q).all() and np.isfinite(p).all()
    cutoff=float(np.quantile(q[:dates.index('2018-01-01')],.98))
    sites.append(dict(name=name,latitude=lat,longitude=lon,threshold=cutoff))
    # i is tomorrow. Inputs stop at i-2, the last complete UTC day.
    for i in range(8,len(q)):
        rain=p[i-8:i-1]
        samples.append(([q[i-2]/cutoff,(q[i-2]-q[i-4])/cutoff,rain[-1],rain[-3:].sum(),rain.sum(),cutoff],
                        q[i]>=cutoff,int(dates[i][:4]),name))
X=np.asarray([r[0] for r in samples],dtype=np.float32)
y=np.array([r[1] for r in samples],dtype=int)
years=np.array([r[2] for r in samples])
train=years<2018
valid=(years>=2018)&(years<2021)
test=years>=2021
params=dict(objective='binary:logistic',base_score=.02,max_depth=3,eta=.1,min_child_weight=5,seed=42,nthread=2)
model=xgb.train(params,xgb.DMatrix(X[train],label=y[train]),num_boost_round=60)
scores=model.predict(xgb.DMatrix(X))
def metric(mask,pred):
    a,b=y[mask].astype(bool),pred[mask]
    tp=int(sum(a&b)); fp=int(sum(~a&b)); fn=int(sum(a&~b))
    return dict(n=len(a),tp=tp,fp=fp,fn=fn,precision=round(tp/max(tp+fp,1),4),
                recall=round(tp/max(tp+fn,1),4),f1=round(2*tp/max(2*tp+fp+fn,1),4))
threshold=max([i/100 for i in range(5,96)],key=lambda t:metric(valid,scores>=t)['f1'])
results=dict(version=xgb.__version__,train=int(sum(train)),validation=metric(valid,scores>=threshold),
             threshold=threshold,test=metric(test,scores>=threshold),persistence=metric(test,X[:,0]>=1),
             sites={s['name']:metric(test & np.array([r[3]==s['name'] for r in samples]),scores>=threshold) for s in sites})
def pack(node):
    if 'leaf' in node:return node['leaf']
    left,right=node['children']
    assert left['nodeid']==node['yes']
    return [int(node['split'][1:]),node['split_condition'],pack(left),pack(right),
            left['cover']/node['cover'],right['cover']/node['cover']]
trees=[pack(json.loads(s)) for s in model.get_dump(dump_format='json',with_stats=True)]
out=root/'frontend/src/utils/flowModel.json'
out.write_text(json.dumps(dict(sites=sites,trees=trees,base=.02,threshold=threshold),separators=(',',':'))+'\n')
(root/'evaluation/risk-results.json').write_text(json.dumps(results,indent=2)+'\n')
(cache/'risk-parity.json').write_text(json.dumps([X[test].tolist(),scores[test].tolist()]))
contributions=model.predict(xgb.DMatrix(X[test]),pred_contribs=True,approx_contribs=False)
(cache/'risk-shap.json').write_text(json.dumps(contributions.tolist()))
print(contributions.shape)
