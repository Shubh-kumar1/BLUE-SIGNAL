import React, { lazy, Suspense } from 'react'
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom'


import PracticeGate from './components/PracticeGate'
import ProtectedRoute from './components/ProtectedRoute'
import AuthPage from './pages/AuthPage'

const Home = lazy(() => import('./pages/Home'))
const CitizenFeed = lazy(() => import('./pages/CitizenFeed'))
const HomeFeed = lazy(() => import('./pages/HomeFeed'))
const UserProfile = lazy(() => import('./pages/UserProfile'))
const AuthorityDashboard = lazy(() => import('./pages/AuthorityDashboard'))

function App() {
  return (
    <Router>

        <div className="app">
          <Suspense fallback={<div className="session-loading" role="status">Opening BlueSignal…</div>}>
            <Routes>
              {/* Public routes */}
              <Route path="/" element={<Home />} />

              {/* Each practice role has its own URL and never changes the signed-in account. */}
              <Route path="/demo/citizen" element={<PracticeGate role="citizen"><CitizenFeed key="practice" /></PracticeGate>} />
              <Route path="/demo/authority" element={<PracticeGate role="authority"><AuthorityDashboard practice /></PracticeGate>} />
              <Route path="/auth" element={<AuthPage />} />

              {/* Protected Routes - Citizen (No Navbar) */}
              <Route
                path="/report"
                element={
                  <ProtectedRoute requiredRole="citizen">
                    <CitizenFeed />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/feed"
                element={
                  <ProtectedRoute requiredRole="citizen">
                    <HomeFeed />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/profile/:username"
                element={
                  <ProtectedRoute requiredRole="citizen">
                    <UserProfile />
                  </ProtectedRoute>
                }
              />

              {/* Protected Routes - Authority */}
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute requiredRole="authority">
                    <AuthorityDashboard />
                  </ProtectedRoute>
                }
              />
            </Routes>
          </Suspense>
        </div>

    </Router>
  )
}

export default App
