export const serverPending = row => ['queued', 'processing'].includes(row.analysis_status)
export const kindsFor = row => row.media_url || row.image ? ['text', 'photo'] : ['text']

export function nextAnalysis(rows, demo, jobs) {
  // Only user-created practice reports run automatically in the simulation.
  for (let i = (rows?.length || 0) - 1; i >= 0; i--) {
    const row = rows[i]
    if (serverPending(row)) continue
    const local = jobs[row.id] || {}
    if (demo && !row.local && !local.requested) continue
    for (const kind of kindsFor(row)) {
      if (row.browser_analysis?.[kind] || local[kind]?.label || local[kind] === 'Unavailable') continue
      return {row, kind}
    }
  }
  return null
}
