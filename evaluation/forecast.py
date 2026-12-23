"""Direct multi-horizon discharge forecasts, normalized by each site's training threshold."""
import json
import sys
from pathlib import Path
import numpy as np
import xgboost as xgb

cache = Path(sys.argv[1])
root = Path(__file__).resolve().parents[1]
utils = root / 'frontend/src/utils'
sites = json.loads((utils/'flowModel.json').read_text())['sites']
flow, rain = [json.loads((cache/f'risk-{k}.json').read_text()) for k in ['flood','archive']]
models, results, parity = [], [], []

def pack(node):
    if 'leaf' in node:
        return node['leaf']
    left, right = node['children']
    assert left['nodeid'] == node['yes']
    return [int(node['split'][1:]), node['split_condition'], pack(left), pack(right)]

for horizon in (1,2,3):
    samples = []
    for s, idx in enumerate((0,1,3)):
        f, w = flow[idx]['daily'], rain[idx]['daily']
        dates = f['time']
        assert dates == w['time'] and dates == np.arange('2000-01-01','2025-01-01',dtype='datetime64[D]').astype(str).tolist()
        q, p = np.array(f['river_discharge'],float), np.array(w['precipitation_sum'],float)
        assert np.isfinite(q+p).all() and min(q.min(),p.min()) >= 0
        t = sites[s]['threshold']
        assert np.isclose(t,np.quantile(q[:dates.index('2018-01-01')],.98))
        for i in range(6,len(q)-horizon-1):
            # i is yesterday. The first target is tomorrow.
            j = i+1+horizon
            x = [q[i]/t,(q[i]-q[i-2])/t,p[i],sum(p[i-2:i+1]),sum(p[i-6:i+1]),t,
                 (q[i]-q[i-1])/t,(q[i]-q[i-6])/t,np.mean(q[i-6:i+1])/t,int(dates[i][5:7])]
            samples.append((x,(q[j]-q[i])/t,int(dates[j][:4]),s))
    X = np.array([a[0] for a in samples],np.float32)
    y,year,site = np.array([a[1:] for a in samples]).T
    train = year < 2018
    model = xgb.train(dict(objective='reg:absoluteerror',base_score=0,max_depth=4,eta=.08,
                           min_child_weight=15,seed=42,nthread=2),
                      xgb.DMatrix(X[train],label=y[train]),num_boost_round=70)
    delta = model.predict(xgb.DMatrix(X))
    pred = np.maximum(0,X[:,0]+delta)
    observed = X[:,0]+y
    errors = abs(pred-observed)
    deployed = errors.copy()
    settings = {}
    for s, info in enumerate(sites):
        val = (site==s)&(year>=2018)&(year<2021)
        test = (site==s)&(year>=2021)
        use = bool(errors[val].mean()<abs(y[val]).mean())
        if not use:
            deployed[site==s] = abs(y[site==s])
        band = float(np.quantile(deployed[val],.9))
        settings[info['name']] = dict(use=use,band=band)
        results.append(dict(day=horizon,site=info['name'],ml=use,n=int(test.sum()),
            persistence=round(float(abs(y[test]).mean()*info['threshold']),3),
            mae=round(float(deployed[test].mean()*info['threshold']),3),
            coverage=round(float((deployed[test]<=band).mean()),4)))
        for i in np.where(test)[0][::31]:
            parity.append([horizon,info['name'],X[i].tolist(),float(pred[i] if use else X[i,0])])
    test = year>=2021
    print(horizon,abs(y[test]).mean(),deployed[test].mean(),settings)
    models.append(dict(settings=settings,trees=[pack(json.loads(tree)) for tree in model.get_dump(dump_format='json')]))
(utils/'outlook.json').write_text(json.dumps(models,separators=(',',':'))+'\n')
(cache/'forecast-parity.json').write_text(json.dumps(parity))
(root/'evaluation/forecast-results.json').write_text(json.dumps(results,indent=2)+'\n')
