import models from './outlook.json' with {type:'json'}

export function estimate(site,features,index){
  const {settings,trees}=models[index]
  const {use,band}=settings[site.name]
  const x=features.map(Math.fround)
  let change=0
  if(use)for(let node of trees){
    while(Array.isArray(node))node=node[x[node[0]]<Math.fround(node[1])?2:3]
    change=Math.fround(change+Math.fround(node))
  }
  const ratio=Math.max(0,Math.fround(x[0]+change))
  const t=site.threshold
  return {flow:ratio*t,low:Math.max(0,ratio-band)*t,high:(ratio+band)*t,
    above:ratio>=1,method:use?'XGBoost':'Persistence'}
}
