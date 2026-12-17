"""Rebuild the before/after table without inference or network requests."""
import json
from pathlib import Path

root = Path(__file__).resolve().parent
before, after = [json.loads((root / ('text-' + name + '.json')).read_text()) for name in ('before', 'after')]
assert len(before) == 290
for old, new in zip(before, after):
    assert (old['case'],old['expected'],old['group']) == (new['case'],new['expected'],new['group'])
    new['baseline'] = old['predicted']

def metrics(rows, key):
    tp = sum(r['expected']==0 and r[key]==0 for r in rows)
    fp = sum(r['expected']!=0 and r[key]==0 for r in rows)
    fn = sum(r['expected']==0 and r[key]!=0 for r in rows)
    tn = len(rows)-tp-fp-fn
    return dict(n=len(rows), correct=sum(r[key]==r['expected'] for r in rows),
                accuracy=round(100*sum(r[key]==r['expected'] for r in rows)/len(rows),2),
                binary_accuracy=round(100*(tp+tn)/len(rows),2), tp=tp, fp=fp, fn=fn, tn=tn,
                flood_f1=round(200*tp/(2*tp+fp+fn),2))

output = {}
for group in ['original','hi','mix','amb','challenge','titles','holdout']:
    rows = [r for r in after if (r['group'] in ('hi','mix','amb') if group=='challenge' else r['group']==group)]
    output[group] = {}
    for key in ['baseline','predicted']:
        values = metrics(rows,key)
        if group in ('titles','holdout'):
            del values['accuracy'], values['correct']
        output[group][key] = values
    print(group, len(rows), [(v.get('accuracy'),v['binary_accuracy'],v['flood_f1']) for v in output[group].values()])
(root/'comparison.json').write_text(json.dumps(output,indent=2)+'\n')
