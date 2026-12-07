import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './theme.css'
import './style.css'
import './utilities.css'
import Account from './Account'

function App() {
  const [status, setStatus] = useState('Checking connection…')
  const [dark,setDark]=useState(()=>localStorage.getItem('devvault.theme')==='dark')
  useEffect(()=>{
    document.documentElement.dataset.theme=dark?'dark':'light'
    document.documentElement.classList.toggle('dark',dark)
  },[dark])
  async function check() {
    setStatus('Checking connection…')
    try {
      const response = await fetch('/api/v1/health', {cache: 'no-store'})
      if (!response.ok || (await response.json()).status !== 'ready') throw Error()
      setStatus('Connected')
    } catch {
      setStatus('Unavailable')
    }
  }
  useEffect(() => { void check() }, [])
  return <div className="app-shell">
    <h1 className="sr-only">Workspace status</h1>
    <Account
      dbStatus={status}
      onCheckDb={check}
      dark={dark}
      onToggleDark={()=>{setDark(!dark);localStorage.setItem('devvault.theme',dark?'light':'dark')}}
    />
  </div>
}
createRoot(document.getElementById('root')!).render(<App/>)
