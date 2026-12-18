import {urgency,verified} from './authority.js'

export function triage(row,demo){
  const saved=row.browser_analysis?.triage
  if(saved)return saved
  if(demo){
    const level=urgency(row)
    return {priority:level==='High'?'First':level==='Medium'?'Soon':'Standard',
      reasons:['Practice preview based on simulated urgency. Production workflows run on real submissions.']}
  }
  return {priority:row.analysis_status==='failed'?'Manual review':'Waiting',
    reasons:[row.analysis_status==='failed'?'Automation unavailable. Review manually.':
      row.analysis_status==='completed'?'No saved workflow for this report.':'Awaiting background analysis. Review is available now.']}
}
const order={First:0,'Manual review':1,Waiting:1,Soon:2,Standard:3}
export function reviewQueue(rows,demo){
  return rows.map(row=>({row,rank:verified(row)?4:order[triage(row,demo).priority]??1}))
    .sort((a,b)=>a.rank-b.rank).map(item=>item.row)
}
