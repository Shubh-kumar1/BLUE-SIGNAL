import Brand from '../components/Brand'
import { disableAlerts } from '../utils/alerts'
import { clearBackground } from '../utils/outbox'
import { rememberPractice } from '../utils/practiceSession'
import React, { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'
import { API_BASE_URL } from '../api/api'
import {prepareLogin,signIn} from '../api/login'
import {
  AUTH_REQUEST_TIMEOUT_MS,
  getAuthErrorMessage,
  parseAuthResponse,
  runAuthSubmission
} from '../utils/auth'
import '../styles/AuthPage.css'

function AuthPage() {
  const navigate = useNavigate()
  const [portal, setPortal] = useState(new URLSearchParams(window.location.search).get('portal') === 'authority' ? 'authority' : 'citizen')
  const [citizenMode, setCitizenMode] = useState('login') // 'login' or 'signup'
  const [citizenData, setCitizenData] = useState({
    username: '',
    email: '',
    password: '',
    full_name: '',
    location: ''
  })
  
  // Authority form state
  const [authorityMode, setAuthorityMode] = useState('login')
  const [authorityData, setAuthorityData] = useState({
    username: '',
    email: '',
    password: '',
    organization: '',
    official_email: '',
    registration_token: ''
  })
  
  const [loading, setLoading] = useState({ citizen: false, authority: false })
  const [slowAuth, setSlowAuth] = useState({ citizen: false, authority: false })
  const [errors, setErrors] = useState({ citizen: '', authority: '' })
  const citizenSubmissionLock = useRef(false)
  const authoritySubmissionLock = useRef(false)
  const loadingTimers = useRef({})
  const warmed=useRef(false)
  const destination=useRef(null)
  function prepare(){
    if(destination.current!==portal){
      destination.current=portal
      const next=portal==='authority'?import('./AuthorityDashboard'):import('./CitizenFeed')
      next.catch(()=>{destination.current=null})
    }
    if(warmed.current || !navigator.onLine)return
    warmed.current=true
    // One lightweight wake-up on user intent, never a keep-alive loop.
    prepareLogin()
  }

  useEffect(() => () => {
    Object.values(loadingTimers.current).forEach(clearTimeout)
  }, [])

  const setPortalLoading = (portal, isLoading) => {
    if(isLoading)prepare()
    setLoading((current) => ({ ...current, [portal]: isLoading }))
    clearTimeout(loadingTimers.current[portal])
    if (isLoading) {
      loadingTimers.current[portal] = setTimeout(() => {
        setSlowAuth((current) => ({ ...current, [portal]: true }))
      }, 3000)
    } else {
      setSlowAuth((current) => ({ ...current, [portal]: false }))
      delete loadingTimers.current[portal]
    }
  }

  // Citizen handlers
  const handleCitizenChange = (e) => {
    setCitizenData({ ...citizenData, [e.target.name]: e.target.value })
    setErrors((current) => ({ ...current, citizen: '' }))
  }

  const handleCitizenSubmit = async (e) => {
    e.preventDefault()
    if (!e.currentTarget.checkValidity()) {
      e.currentTarget.reportValidity()
      return
    }
    setErrors((current) => ({ ...current, citizen: '' }))

    let accountCreated = false
    try {
      await runAuthSubmission(citizenSubmissionLock, (isLoading) => {
        setPortalLoading('citizen', isLoading)
      }, async () => {
        if (citizenMode === 'signup') {
          await axios.post(`${API_BASE_URL}/api/auth/register`, {
            ...citizenData,
            role: 'citizen'
          }, { timeout: AUTH_REQUEST_TIMEOUT_MS })
          accountCreated = true
        }

        const response = await signIn({
          username: citizenData.username,
          password: citizenData.password
        })
        const authData = parseAuthResponse(response, 'citizen')

        try {
          if (authData.user.practice) {
            const role = authData.user.role
            sessionStorage.setItem('practice-' + role, authData.token)
            rememberPractice(authData)
            navigate('/demo/' + role)
            return
          }
          await Promise.all([disableAlerts({leaving:true}).catch(() => {}),clearBackground()])
          localStorage.setItem('token', authData.token)
          localStorage.setItem('user', JSON.stringify(authData.user))
        } catch (storageError) {
          const error = new Error('Could not save session')
          error.code = 'SESSION_STORAGE_FAILED'
          throw error
        }
        navigate('/report')
      })
    } catch (err) {
      setErrors((current) => ({
        ...current,
        citizen: getAuthErrorMessage(err, accountCreated)
      }))
    }
  }

  // Authority handlers
  const handleAuthorityChange = (e) => {
    setAuthorityData({ ...authorityData, [e.target.name]: e.target.value })
    setErrors((current) => ({ ...current, authority: '' }))
  }

  const handleAuthoritySubmit = async (e) => {
    e.preventDefault()
    if (!e.currentTarget.checkValidity()) {
      e.currentTarget.reportValidity()
      return
    }
    setErrors((current) => ({ ...current, authority: '' }))

    let accountCreated = false
    try {
      await runAuthSubmission(authoritySubmissionLock, (isLoading) => {
        setPortalLoading('authority', isLoading)
      }, async () => {
        if (authorityMode === 'signup') {
          await axios.post(`${API_BASE_URL}/api/auth/register`, {
            username: authorityData.username,
            email: authorityData.official_email || authorityData.email,
            password: authorityData.password,
            full_name: authorityData.organization,
            role: 'authority',
            authority_registration_token: authorityData.registration_token
          }, { timeout: AUTH_REQUEST_TIMEOUT_MS })
          accountCreated = true
        }

        const response = await signIn({
          username: authorityData.username,
          password: authorityData.password
        })
        const authData = parseAuthResponse(response, 'authority')

        try {
          if (authData.user.practice) {
            const role = authData.user.role
            sessionStorage.setItem('practice-' + role, authData.token)
            rememberPractice(authData)
            navigate('/demo/' + role)
            return
          }
          await Promise.all([disableAlerts({leaving:true}).catch(() => {}),clearBackground()])
          localStorage.setItem('token', authData.token)
          localStorage.setItem('user', JSON.stringify(authData.user))
        } catch (storageError) {
          const error = new Error('Could not save session')
          error.code = 'SESSION_STORAGE_FAILED'
          throw error
        }
        navigate('/dashboard')
      })
    } catch (err) {
      setErrors((current) => ({
        ...current,
        authority: getAuthErrorMessage(err, accountCreated)
      }))
    }
  }

  const [visible,setVisible]=useState(false)
  const citizen = portal === 'citizen'
  const mode = citizen ? citizenMode : authorityMode
  const signup = mode === 'signup'
  const data = citizen ? citizenData : authorityData
  const busy = loading.authority || loading.citizen
  function field(name, label, type = 'text', autoComplete) {
    return <label>{label}
      <input name={name} type={name==='password' && visible?'text':type} autoComplete={autoComplete} required
        minLength={type === 'password' && signup ? 6 : 1}
        value={data[name]} onChange={citizen ? handleCitizenChange : handleAuthorityChange}/>
    </label>
  }
  return <main className="access">
    <aside>
      <a href="/"><Brand/></a>
      {citizen ? <div><small>COMMUNITY FLOOD REPORTING</small>
        <h1>See flooding?<br/>Put it on the map.</h1>
        <p>Mark the location, add a photo and share what you see. If your connection drops, your report stays on this device until it can send.</p>
      </div>
      : <div><small>AUTHORITY DASHBOARD</small>
        <h1>Track reports.<br/>Spot clusters.</h1>
        <p>Explore the flood map, review incoming reports and compare urgency across locations.</p>
      </div>}
      <span>{citizen ? '01  Pin location　 /　 02  Add details　 /　 03  Send' : 'Flood map　 /　 Live reports　 /　 Analytics'}</span>
    </aside>
    <section>
      <form onFocus={prepare} onSubmit={citizen ? handleCitizenSubmit : handleAuthoritySubmit}>
        <small className="bs-kicker">{citizen ? 'Citizen reporting' : 'Authority workspace'}</small><h2>{signup ? 'Create an account' : 'Welcome back'}</h2>
        <div className="portals">{['citizen','authority'].map(role =>
          <button type="button" key={role} disabled={busy} aria-pressed={portal === role}
            onClick={() => {setVisible(false);setPortal(role)}}>{role === 'citizen' ? 'Citizen' : 'Authority'}</button>)}</div>
        {signup && (citizen ? field('full_name','Full name') : field('organization','Organisation'))}
        {signup && field(citizen ? 'email' : 'official_email',citizen ? 'Email' : 'Official email','email','email')}
        {field('username','Username','text','username')}
        {field('password','Password','password',signup ? 'new-password' : 'current-password')}
        <button className="password-toggle" type="button" onClick={()=>setVisible(!visible)}>{visible?'Hide password':'Show password'}</button>
        {signup && !citizen && field('registration_token','Authority registration token','password')}
        {slowAuth[portal] && <div role="status">Still connecting. Your session will open automatically.</div>}
        {errors[portal] && <div role="alert">{errors[portal]}</div>}
        <button className="primary" disabled={busy}>{busy ? (signup ? 'Creating account…' : 'Signing in…') : signup ? 'Create account' : 'Sign in →'}</button>
        <button type="button" disabled={busy} onClick={() => {
          setVisible(false); (citizen ? setCitizenMode : setAuthorityMode)(signup ? 'login' : 'signup')
          setErrors({citizen:'',authority:''})
        }}>{signup ? 'Already registered? Sign in' : 'New here? Create an account'}</button>

      </form>
    </section>
  </main>
}
export default AuthPage
