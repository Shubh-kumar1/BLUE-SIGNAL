"""Recompute metrics and the chart solely from the committed observations."""
import json
import math
from pathlib import Path
from statistics import mean, median

root = Path(__file__).parent


def read(name):
    return json.loads((root / (name + '.json')).read_text())


def latency(xs):
    xs = sorted(xs)
    return dict(n=len(xs),mean=round(mean(xs),3),p50=round(median(xs),3),
                p95=round(xs[math.ceil(len(xs)*.95)-1],3),max=round(max(xs),3))


def binary(pairs):
    tp, fn, fp, tn = (pairs.count(x) for x in [(1,1),(1,0),(0,1),(0,0)])
    assert tp+fn+fp+tn == len(pairs) == 100
    return dict(tp=tp, fn=fn, fp=fp, tn=tn, accuracy=tp+tn,
                precision=round(100*tp/(tp+fp),2),recall=round(100*tp/(tp+fn),2),
                f1=round(200*tp/(2*tp+fp+fn),2))


def api_summary(file):
    data = read(file)
    assert data['counts'] == [50]*5
    result = []
    for run in data['runs']:
        ok = [ms for _,status,ms in run['calls'] if status == 200]
        assert len(run['calls']) == 500
        result.append(dict(clients=run['concurrency'],errors=500-len(ok),
                           rps=round(len(ok)/run['seconds'],2),**latency(ok)))
    return result


def event_summary(file):
    rows = read(file)['samples']
    assert len(rows)==50 and all(r['id']==r['writes']==i for i,r in enumerate(rows,1))
    return {key:latency([r[key] for r in rows]) for key in ('eventMs','pollMs','cleared') if key in rows[0]}


a = read('predictions')
assert len(set(x['sha256'] for x in a)) == 100
text = read('text')
matrix = [[sum(r['truth']==i and r['prediction']==j for r in text) for j in range(3)] for i in range(3)]
summary = {key:binary([(r['label'],int(r[key][0]==0)) for r in a]) for key in ('photo','text')}
summary['citizen_binary'] = binary([(int(r['truth']==0),int(r['prediction']==0)) for r in text])
summary['citizen_matrix'] = matrix
summary['citizen_accuracy'] = sum(matrix[i][i] for i in range(3))
paired = [r for r in a if 'cold_ms' in r]
assert len(paired) == 50
for key in ['warm_ms','cold_ms','retained_mib','peak_mib']:
    summary[key] = latency([r[key] for r in paired])
summary['offline'] = event_summary('offline')
summary['api'] = api_summary('api')
summary['initial'] = {'api':api_summary('initial/api'),'offline':event_summary('initial/offline')}
summary['median_sse_reduction_pct'] = round(100*(1-summary['offline']['eventMs']['p50']/summary['offline']['pollMs']['p50']),2)
summary['median_warm_reduction_pct'] = round(100*(1-summary['warm_ms']['p50']/summary['cold_ms']['p50']),2)
browser = read('browser')
memory = read('memory')
assert [r['id'] for r in browser] == [r['id'] for r in paired]
assert [r['id'] for r in memory] == [r['id'] for r in paired[:10]]
summary['browser'] = {k:latency([r[k] for r in browser]) for k in ('cold','warm')}
summary['memory'] = {
    'both':latency([r['both'] for r in memory]),
    'split':latency([max(r['text'],r['photo']) for r in memory])
}
for category, low, high in [('browser','warm','cold'),('memory','split','both')]:
    group = summary[category]
    group['median_reduction_pct'] = round(100*(1-group[low]['p50']/group[high]['p50']),2)
(root/'summary.json').write_text(json.dumps(summary,indent=2)+'\n')

# Dependency-free static charts.
items = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 895" font-family="Arial,sans-serif" font-size="16" fill="#16314e">',
         '<rect width="900" height="895" fill="#f6f9ff"/>']


def label(x,y,text,size=16,weight=400):
    items.append(f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{weight}">{text}</text>')


def chart(y,title,rows):
    label(30,y,title,19,700)
    limit = max(n for _, n in rows)
    for i,(name,n) in enumerate(rows):
        top = y+16+30*i
        label(30,top+15,name)
        width = 500*n/limit
        color = '#0a827a' if i==0 else '#2864c7'
        items.append(f'<rect x="230" y="{top}" width="{width}" height="19" fill="{color}" rx="4"/>')
        label(243+width,top+15,str(n))


label(30,40,'BlueSignal   /   Local evaluation',26,700)
chart(84,'Reconnect to authority event, median ms · 50 paired reports',
      [('Server-sent events',summary['offline']['eventMs']['p50']),('2-second polling',summary['offline']['pollMs']['p50'])])
chart(200,'API read latency, p95 ms · 500 authenticated requests per level',
      [(str(r['clients'])+' concurrent',r['p95']) for r in summary['api']])
chart(375,'CPU inference, median ms · 50 paired photo and text inputs',
      [('Reused sessions',summary['warm_ms']['p50']),('Fresh processes',summary['cold_ms']['p50'])])
chart(490,'Flood detection on 100 images · percent',
      [(k.title(),summary['photo'][k]) for k in ['accuracy','precision','recall','f1']])
chart(650,'Chrome worker latency, median ms · 50 paired inputs',
      [('Reused worker',summary['browser']['warm']['p50']),('Fresh worker',summary['browser']['cold']['p50'])])
chart(760,'Model process memory, median peak MiB · 10 paired inputs',
      [('Sequential workers',summary['memory']['split']['p50']),('Both sessions loaded',summary['memory']['both']['p50'])])
label(30,875,'Localhost measurements. Reused Python sessions are an experiment. See README for design and limitations.',14)
(root/'results.svg').write_text('\n'.join(items+['</svg>'])+'\n',encoding='utf8')
