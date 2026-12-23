import {located} from './authority.js'

export function candidates(rows, now) {
  const time = r => new Date(r.created_at ?? r.createdAt).getTime()
  return rows.filter(r=>located(r) && time(r)<=now && now-time(r)<=86400000)
    .sort((a,b)=>time(b)-time(a))
}

// Spherical approximation for practice data and disconnected snapshots.
export function localGroups(rows) {
  const rad = Math.PI/180
  const near = (a,b) => {
    const dy = (a.latitude-b.latitude)*rad/2
    const dx = (a.longitude-b.longitude)*rad/2
    return Math.sin(dy)**2 + Math.cos(a.latitude*rad)*Math.cos(b.latitude*rad)*Math.sin(dx)**2
      <= Math.sin(250/6371008.8)**2
  }
  const remaining = new Set(rows)
  const groups = []
  for (const seed of remaining) {
    remaining.delete(seed)
    const group = [seed]
    for (const point of group) {
      for (const next of remaining) {
        if (near(point,next)) {
          remaining.delete(next)
          group.push(next)
        }
      }
    }
    if (group.length>=3) groups.push(group.map(r=>r.id))
  }
  return groups.sort((a,b)=>b.length-a.length)
}
