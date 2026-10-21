import { useState, useEffect } from 'react'
import './App.css'

function App() {
  const [apiStatus, setApiStatus] = useState('Checking...')

  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data) => {
        if (data && data.message) {
          setApiStatus(data.message)
        } else {
          setApiStatus('API is running')
        }
      })
      .catch(() => {
        setApiStatus('Backend server offline or not connected')
      })
  }, [])

  return (
    <div className="spaceone-container">
      <header className="spaceone-header">
        <h1>SpaceOne</h1>
        <p className="subtitle">Initial Development Foundation</p>
      </header>
      <main className="spaceone-card">
        <h2>System Status</h2>
        <div className="status-badge">
          <span className="status-label">API Health:</span>
          <span className="status-value">{apiStatus}</span>
        </div>
      </main>
    </div>
  )
}

export default App
