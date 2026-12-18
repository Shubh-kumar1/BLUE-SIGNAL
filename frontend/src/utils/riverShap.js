import model from './flowModel.json' with {type:'json'}

// Exact path-dependent SHAP for six features. A missing split follows
// both branches weighted by their training Hessian cover.
function expected(node,mask,x){
  if(typeof node==='number')return node
  const [i,split,left,right,wL,wR]=node
  if(mask & (1<<i))return expected(x[i]<Math.fround(split)?left:right,mask,x)
  return wL*expected(left,mask,x)+wR*expected(right,mask,x)
}

// |S|! (5-|S|)! / 6!
const weights=[1/6,1/30,1/60,1/60,1/30,1/6]
const bits=Array.from({length:64},(_,m)=>m.toString(2).replaceAll('0','').length)
export function explain(features){
  if(features.length!==6 || !features.every(Number.isFinite))throw Error('Invalid river inputs')
  const x=features.map(Math.fround)
  const values=new Float64Array(64).fill(Math.log(model.base/(1-model.base)))
  for(let mask=0;mask<64;mask++){
    for(const tree of model.trees)values[mask]+=expected(tree,mask,x)
  }
  const contributions=x.map((_,i)=>{
    const bit=1<<i
    let sum=0
    for(let mask=0;mask<64;mask++){
      if(!(mask&bit))sum+=weights[bits[mask]]*(values[mask|bit]-values[mask])
    }
    return sum
  })
  return {baseline:values[0],contributions,margin:values[63],trigger:Math.log(model.threshold/(1-model.threshold))}
}
