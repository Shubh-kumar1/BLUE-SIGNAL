import Brand from '../components/Brand'
import { disableAlerts } from '../utils/alerts'
import { clearBackground } from '../utils/outbox'
import React from 'react'
import { Link, useNavigate } from 'react-router-dom'
import FloodMap from '../components/FloodMap'
import '../styles/Home.css'

const examples = [
  {id:1, title:'Flooded underpass', location_name:'Sion', latitude:19.044, longitude:72.863, urgency_level:'High', description:'Water covers both lanes beneath the railway bridge.'},
  {id:2, title:'Water on the road', location_name:'Bandra East', latitude:19.058, longitude:72.844, urgency_level:'Medium', description:'Traffic is moving slowly near the station.'},
  {id:3, title:'Standing water', location_name:'Dadar', latitude:19.018, longitude:72.842, urgency_level:'Low', description:'Shallow puddles remain along the pavement.'}
]

export default function Home() {
  const navigate=useNavigate()
  const user = JSON.parse(localStorage.getItem('user') || 'null')
  return <main className="landing">
    <header><Brand/><a className="how-link" href="#how">How it works</a>
      <div>{user && <button onClick={async () => {
        await Promise.all([disableAlerts({leaving:true}).catch(() => {}),clearBackground()])
        localStorage.removeItem('user')
        localStorage.removeItem('token')
        navigate('/auth',{replace:true})
      }}>Sign out</button>} <Link to={!user ? '/auth' : user.role === 'authority' ? '/dashboard' : '/feed'}>
        {!user ? 'Sign in' : user.role === 'authority' ? 'Dashboard' : 'My feed'} ↗
      </Link></div></header>
    <div className="overview">
      <section className="intro">
        <small>COMMUNITY FLOOD MONITORING</small>
        <h1>Report floods.<br/><em>Help your city.</em></h1>
        <p>Show local authorities where water is rising. Pin the location, add a photo and send your report when you reconnect.</p>
        <Link to={user?.role === 'authority' ? '/dashboard' : user ? '/report' : '/auth'}>
          {user?.role === 'authority' ? 'Open dashboard' : 'Report flooding'} &nbsp; →</Link>{!user && <Link className="tour" to="/auth?portal=authority">Authority sign in</Link>}
      </section>
      <section className="sample">
        <small>Mumbai · Sample map</small>
        <div>Select a pin to explore fictional reports.</div>
        <FloodMap reports={examples}/>
      </section>
    </div>
    <section id="how" aria-label="How it works">
      <div><b>01</b><strong>Mark the location</strong><p>Use GPS or place a pin on the map.</p></div>
      <div><b>02</b><strong>Describe the flooding</strong><p>Add details and an optional photo.</p></div>
      <div><b>03</b><strong>Track your report</strong><p>Check delivery and verification in My reports.</p></div>
    </section>
  </main>
}
