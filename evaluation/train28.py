"""Fit on Phase 27 plus 40 new pairs. Reserve last 20 pairs until weights freeze."""
import json,sys
import numpy as np
from pathlib import Path
rows=[json.loads(s) for s in Path(sys.argv[1]).read_text(encoding='utf-8-sig').splitlines()]
assert len(rows)==len({r['sha'] for r in rows})==160
train=[r for r in rows if r['i']<40]
x=np.array([v for r in train for v in r['scores']])
y=np.repeat([1 if r['kind']=='ai' else -1 for r in train],2)
mean=x.mean(0)
sd=np.maximum(x.std(0),1e-5)
z=(x-mean)/sd
weights=np.linalg.solve(z.T@z+10*np.eye(len(mean)),z.T@y)/sd
model={'mean':mean.tolist(),'weights':weights.tolist(),'bias':0}
Path(sys.argv[2]).write_text(json.dumps(model,indent=2)+'\n')
for variant in range(2):
 for group in ['real','ai']:
  test=[r for r in rows if r['i']>=40 and r['kind']==group]
  pred=(np.array([r['scores'][variant] for r in test])-mean)@weights
  print(variant,group,sum(pred>=0),np.round(pred,2))
