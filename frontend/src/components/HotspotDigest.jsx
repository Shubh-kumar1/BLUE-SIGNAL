import { useEffect, useRef, useState } from 'react'
import axios from 'axios'
import { API_BASE_URL } from '../api/api'

export default function HotspotDigest({ report, reports, onSelectReport }) {
  const [digest, setDigest] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const request = useRef(null)

  useEffect(() => () => request.current?.abort(), [])

  async function loadDigest() {
    const controller = new AbortController()
    request.current = controller
    setLoading(true)
    setError('')
    try {
      const response = await axios.get(
        API_BASE_URL + '/api/auth/authority/hotspots/' + report.id + '/digest',
        {
          signal: controller.signal,
          headers: { Authorization: 'Bearer ' + localStorage.getItem('token') },
        },
      )
      if (!controller.signal.aborted) setDigest(response.data)
    } catch {
      if (!controller.signal.aborted) setError('Could not load the hotspot digest. Try again.')
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }

  return (
    <div className="section">
      <h3>HOTSPOT DIGEST</h3>
      <button type="button" className="btn" onClick={loadDigest} disabled={loading}>
        {loading ? 'Loading…' : digest ? 'Refresh digest' : 'View nearby report digest'}
      </button>
      {error && <p role="alert">{error}</p>}
      {digest && (
        <div aria-live="polite">
          <p>Within {digest.radius_km} km: {digest.current_count} reports in the last {digest.window_hours} hours, compared with {digest.previous_count} in the prior window. {digest.verified_count} verified in the current window.</p>
          {Object.entries(digest.urgency_counts).length > 0 && (
            <p>Urgency: {Object.entries(digest.urgency_counts).map(([label, count]) => label + ': ' + count).join(', ')}</p>
          )}
          {digest.mixed_flood_labels && <p>Nearby reports have different flood-type labels. Review the sources before drawing conclusions.</p>}
          {digest.sources.length > 0 && (
            <>
              <h4>Latest source reports</h4>
              <ul>
                {digest.sources.map(source => {
                  const item = reports.find(candidate => candidate.id === source.report_id)
                  return (
                    <li key={source.report_id}>
                      {item && source.report_id !== report.id ? (
                        <button type="button" className="btn" onClick={() => onSelectReport(item)}>{source.title}</button>
                      ) : source.title}
                      {' · '}{source.flood_type || 'Unclassified'}
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </div>
      )}
    </div>
  )
}
