import { disableAlerts } from '../utils/alerts'
import { clearBackground } from '../utils/outbox'
import React from 'react'
import { Link } from 'react-router-dom'
import { isDemo } from '../utils/outbox'
import FloodMap from '../components/FloodMap'
import '../styles/Home.css'

const examples = [
  {id:1, title:'Flooded underpass', location_name:'Sion', latitude:19.044, longitude:72.863, urgency_level:'High', description:'Water covers both lanes beneath the railway bridge.'},
  {id:2, title:'Water on the road', location_name:'Bandra East', latitude:19.058, longitude:72.844, urgency_level:'Medium', description:'Traffic is moving slowly near the station.'},
  {id:3, title:'Standing water', location_name:'Dadar', latitude:19.018, longitude:72.842, urgency_level:'Low', description:'Shallow puddles remain along the pavement.'}
]

export default function Home() {
  const user = JSON.parse(localStorage.getItem('user') || 'null')
  return <main className="landing">
    <header><strong><span>≋</span> BlueSignal</strong>
      <div>{user && <button onClick={async () => {
        await disableAlerts().catch(() => {})
        await clearBackground()
        localStorage.removeItem('user')
        localStorage.removeItem('token')
        window.location.reload()
      }}>Sign out</button>} <Link to={!user ? '/auth' : user.role === 'authority' ? '/dashboard' : isDemo() ? '/report' : '/feed'}>
        {!user ? 'Sign in' : user.role === 'authority' ? 'Dashboard' : isDemo() ? 'Practice' : 'My feed'} ↗
      </Link></div></header>
    <div className="overview">
      <section className="intro">
        <small>COMMUNITY FLOOD MONITORING</small>
        <h1>Flood reports,<br/><em>street by street.</em></h1>
        <p>Pin the flooding, add a photo and share what you see. Lose your connection? Save your report offline and send it when you reconnect.</p>
        <Link to={user?.role === 'authority' ? '/dashboard' : user ? '/report' : '/auth'}>
          {user?.role === 'authority' ? 'Open dashboard' : 'Report flooding'} &nbsp; →</Link>{!user && <Link className="tour" to="/auth?portal=authority">Authority demo</Link>}
      </section>
      <section className="sample">
        <small>MUMBAI &nbsp; / &nbsp; INTERACTIVE DEMO</small>
        <div>Fictional reports for practice. No live alerts.</div>
        <FloodMap reports={examples}/>
      </section>
    </div>
  </main>
}
