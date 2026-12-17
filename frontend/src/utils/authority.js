export const authorityDemo = 'blue-authority-simulation'

export function urgency(row) {
  const label = String(row.urgency_level || '').toLowerCase()
  if (/urgent|high|critical|panic|severe/.test(label)) return 'High'
  if (/alert|caution|medium|moderate/.test(label)) return 'Medium'
  if (/normal|low|safe/.test(label)) return 'Low'
  return 'Unclassified'
}

export function located(row) {
  return Number.isFinite(row.latitude) && Math.abs(row.latitude) <= 90 &&
    Number.isFinite(row.longitude) && Math.abs(row.longitude) <= 180
}

export const verified = row => row.verified === true || row.status?.toLowerCase() === 'verified'
export const coords = row => [row.latitude, row.longitude]
export const colors = { High: '#c43346', Medium: '#ba6605', Low: '#078579', Unclassified: '#63768c' }

export function updateReports(rows, next) {
  if (rows.some(row => row.id === next.id)) {
    return rows.map(row => row.id === next.id ? { ...row, ...next } : row)
  }
  return [next, ...rows]
}

export function breakdown(rows, key) {
  const counts = new Map()
  for (const row of rows) {
    const name = key(row) || 'Unclassified'
    counts.set(name, (counts.get(name) || 0) + 1)
  }
  return [...counts.entries()].sort((a,b) => b[1] - a[1])
}

const sites = [
  ['Sion',19.043,72.863,'Underpass filled with water','Water covers both lanes under the railway bridge.','Urban flooding'],
  ['Kurla West',19.073,72.878,'Riverbank path flooded','Water has reached the footpath beside the river.','River overflow'],
  ['Dadar',19.019,72.843,'Water collecting near station','Buses are moving slowly through standing water.','Drainage failure'],
  ['Bandra East',19.058,72.849,'Water entering ground floor','Residents report water entering the building lobby.','Urban flooding'],
  ['Chembur',19.05,72.90,'Blocked roadside drains','Water is pooling along the edge of the market.','Drainage failure'],
  ['Mahim',19.039,72.84,'High tide at waterfront','Sea water has reached the promenade.','Coastal flooding']
]

export function sample(id) {
  const [name, lat, lng, title, description, type] = sites[[0,1,2,0,3,4,1,5,0,2,1][id % 11]]
  return {
    id, title, description, location_name: name, flood_type: type,
    latitude: lat + Math.sin(id * 4) * .004,
    longitude: lng + Math.cos(id * 5) * .004,
    urgency_level: ['High','Medium','Low','Medium','High','Low','Medium'][id % 7],
    status: id % 3 === 0 ? 'verified' : 'pending'
  }
}
