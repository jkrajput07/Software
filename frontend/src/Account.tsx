import { FormEvent, lazy, Suspense, useEffect, useRef, useState } from 'react'
import {
  CheckSquare, Eye, EyeOff, FileLock2, FolderKanban, KeyRound, LayoutDashboard, Lock, LogIn,
  Moon, PanelLeftClose, PanelLeftOpen, RefreshCw, Search, Server, Shield, ShieldAlert, ShieldCheck,
  Smartphone, Sun, User
} from 'lucide-react'
import Vault from './Vault'
import Projects from './Projects'
import Catalog from './Catalog'
import Work from './Work'
const Dashboard=lazy(()=>import('./Dashboard'))
import Security from './Security'
import Files from './Files'

type State = 'unauthenticated' | 'mfa_pending' | 'authenticated'
interface AccountProps {
  dbStatus: string
  onCheckDb: () => void
  dark: boolean
  onToggleDark: () => void
}
const navGroups=[
  {
    heading:'CORE',
    items:[
      {label:'Dashboard',icon:LayoutDashboard},
      {label:'Projects',icon:FolderKanban},
      {label:'Technical assets',icon:Server},
      {label:'Tasks and documents',icon:CheckSquare},
      {label:'Files',icon:FileLock2},
    ]
  },
  {
    heading:'SECURITY',
    items:[
      {label:'Vault',icon:KeyRound},
      {label:'Security',icon:ShieldAlert},
    ]
  }
]
const pageTitles: Record<string, string> = {
  Dashboard: 'Control center',
  Projects: 'Projects',
  'Technical assets': 'Technical assets',
  'Tasks and documents': 'Tasks and documents',
  Files: 'Protected files',
  Vault: 'Encrypted vault',
  Security: 'Security center',
}
const destinations=navGroups.flatMap(g=>g.items.map(i=>i.label))

export default function Account({dbStatus,onCheckDb,dark,onToggleDark}: AccountProps) {
  const [state, setState] = useState<State>('unauthenticated')
  const [csrf, setCsrf] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [showPw, setShowPw] = useState(false)
  const [page,setPage]=useState('Dashboard')
  const [compact,setCompact]=useState(()=>window.matchMedia("(max-width:860px)").matches)
  const [find,setFind]=useState('')
  const palette=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const abort=new AbortController()
    fetch('/api/v1/auth/session',{headers:{'X-DevVault-Request':'1'},cache:'no-store',signal:abort.signal})
      .then(async r=>{
        if(!r.ok)return
        const result=await r.json()
        if(result.state==='authenticated'&&result.csrf){setCsrf(result.csrf);setState('authenticated')}
      })
      .catch(()=>undefined)
    return ()=>abort.abort()
  },[])
  useEffect(()=>{
    if(state!=='authenticated')return
    let cancelled=false
    let minutes=15
    let timer=0
    function clearPrivateView(){
      if(cancelled)return
      setState('unauthenticated');setCsrf('');setPage('Dashboard')
    }
    function reset(){
      window.clearTimeout(timer)
      timer=window.setTimeout(()=>{
        void fetch('/api/v1/auth/logout',{method:'POST',headers:{'X-CSRF-Token':csrf}}).catch(()=>undefined)
        clearPrivateView()
      },minutes*60000)
    }
    async function policy(){
      try{
        const r=await fetch('/api/v1/auth/preferences')
        if(r.status===401){clearPrivateView();return}
        if(r.ok&&!cancelled){minutes=(await r.json()).idle_minutes;reset()}
      }catch{ /* The server also checks expiry on every private request. */ }
    }
    function visible(){if(!document.hidden)void policy()}
    void policy();reset()
    window.addEventListener('pointerdown',reset);window.addEventListener('keydown',reset)
    window.addEventListener('devvault-preferences',policy);document.addEventListener('visibilitychange',visible)
    return ()=>{cancelled=true;clearTimeout(timer);window.removeEventListener('pointerdown',reset)
      window.removeEventListener('keydown',reset);window.removeEventListener('devvault-preferences',policy);document.removeEventListener('visibilitychange',visible)}
  },[csrf,state])
  useEffect(()=>{
    function keys(e:KeyboardEvent){
      if(state==='authenticated'&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
        e.preventDefault();setFind('');palette.current?.showModal()
      }
    }
    window.addEventListener('keydown',keys)
    return ()=>window.removeEventListener('keydown',keys)
  },[state])
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = Object.fromEntries(new FormData(form))
    const endpoint = state === 'authenticated' ? 'logout' : state === 'mfa_pending' ? 'verify' : 'login'
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/v1/auth/' + endpoint, {
        method: 'POST', headers: {'Content-Type':'application/json','X-DevVault-Request':'1','X-CSRF-Token':csrf},
        body: JSON.stringify(fields)
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.detail || 'Request failed')
      form.reset()
      setCsrf(result.csrf || '')
      setState(result.state)
      setPage('Dashboard')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Connection unavailable')
    } finally { setBusy(false) }
  }

  const connected = dbStatus === 'Connected'

  if (state !== 'authenticated') {
    return <>
      <header className="topbar">
        <div className="brand">
          <span className="brand-logo"><ShieldCheck size={18} strokeWidth={1.75} aria-hidden="true"/></span>
          <div className="brand-inline">
            <span className="brand-name">DevVault</span>
            <span className="brand-host">127.0.0.1:8420</span>
          </div>
        </div>
        <div className="topbar-actions">
          <section className={`db-pill-light ${connected ? '' : 'is-warn'}`} aria-label="Database status">
            <span className={`status-dot ${connected ? 'ok' : 'warn'}`} aria-hidden="true"/>
            <h2 className="sr-only">Local PostgreSQL</h2>
            <span role="status">PostgreSQL: {dbStatus}</span>
          </section>
          <button type="button" className="btn-outline btn-sm" onClick={onCheckDb} disabled={dbStatus.startsWith('Checking')} aria-label="Refresh connection status">
            <RefreshCw size={14} strokeWidth={1.75} aria-hidden="true"/>
            <span>Refresh</span>
          </button>
          <button type="button" className="icon-btn" onClick={onToggleDark} aria-label={dark?'Switch to light theme':'Switch to dark theme'}>
            {dark ? <Sun size={16} strokeWidth={1.75} aria-hidden="true"/> : <Moon size={16} strokeWidth={1.75} aria-hidden="true"/>}
          </button>
        </div>
      </header>
      <main className="auth-stage">
        <form key={state} className="auth-card" onSubmit={submit}>
          <header className="auth-header-block">
            <div className="auth-header-top">
              <div className="auth-header-left">
                <span className="auth-icon">
                  {state === 'mfa_pending' ? <ShieldCheck size={16} strokeWidth={1.75} aria-hidden="true"/> : <KeyRound size={16} strokeWidth={1.75} aria-hidden="true"/>}
                </span>
                <h2 className="auth-title">{state === 'mfa_pending' ? 'Verify your identity' : 'Owner authentication'}</h2>
              </div>
              <span className="auth-local-tag">LOCAL ONLY</span>
            </div>
            <p className="auth-sub">
              {state === 'mfa_pending'
                ? 'Complete TOTP two-factor verification to unlock this session.'
                : 'Unlock your local DevVault Control Center workspace.'}
            </p>
          </header>

          <div className="auth-steps" aria-hidden="true">
            <span className={`auth-step ${state === 'unauthenticated' ? 'active' : 'done'}`}>
              <span className="text-mono-sm">1.</span>
              <span>Credentials</span>
            </span>
            <span className={`auth-step ${state === 'mfa_pending' ? 'active' : ''}`}>
              <span className="text-mono-sm">2.</span>
              <span>TOTP MFA</span>
            </span>
          </div>

          <div className="auth-fields">
            {state === 'unauthenticated' && <>
              <label>
                <span>Username or email</span>
                <div className="input-icon-wrap">
                  <User size={16} strokeWidth={1.75} className="input-leading-icon" aria-hidden="true"/>
                  <input name="identifier" autoComplete="username" placeholder="username or email" required />
                </div>
              </label>
              <label>
                <div className="auth-label-row">
                  <span>Password</span>
                  <span className="micro-mono">Min 15 chars</span>
                </div>
                <div className="input-icon-wrap has-trailing">
                  <Lock size={16} strokeWidth={1.75} className="input-leading-icon" aria-hidden="true"/>
                  <input type={showPw ? 'text' : 'password'} name="password" className="mono-input" autoComplete="current-password" placeholder="Minimum 15 characters" required />
                  <button type="button" className="input-trailing-btn" onClick={()=>setShowPw(v=>!v)} aria-label={showPw ? 'Hide password' : 'Show password'}>
                    {showPw ? <EyeOff size={16} strokeWidth={1.75} aria-hidden="true"/> : <Eye size={16} strokeWidth={1.75} aria-hidden="true"/>}
                  </button>
                </div>
              </label>
            </>}
            {state === 'mfa_pending' && <>
              <div className="mfa-hint-box">
                <Smartphone size={16} strokeWidth={1.75} aria-hidden="true"/>
                <p>Enter the 6-digit TOTP code from your authenticator app or an unused offline recovery code.</p>
              </div>
              <label>
                <span>Authenticator or recovery code</span>
                <input name="code" className="mfa-code-input" autoCapitalize="none" spellCheck={false} autoComplete="one-time-code" inputMode="numeric" placeholder="000 000" required />
              </label>
            </>}
            {message && <p role="alert">{message}</p>}
            <button className="btn-primary-full" disabled={busy}>
              {state === 'mfa_pending' ? <ShieldCheck size={16} strokeWidth={1.75} aria-hidden="true"/> : <LogIn size={16} strokeWidth={1.75} aria-hidden="true"/>}
              <span>{state === 'mfa_pending' ? 'Verify' : 'Sign in'}</span>
            </button>
          </div>

          <footer className="auth-footnote">
            <Lock size={14} strokeWidth={1.75} aria-hidden="true"/>
            <span>HTTP-only server-side sessions · Zero browser token storage · AES-256-GCM vault</span>
          </footer>
        </form>
      </main>
    </>
  }

  return <div className={`workspace ${compact ? 'is-compact' : ''}`}>
    <a className="skip-content" href="#workspace-content">Skip to content</a>
    <aside className="sidebar">
      <div className="sidebar-main">
        <div className="sidebar-brand">
          <span className="brand-logo"><Shield size={16} strokeWidth={1.75} aria-hidden="true"/></span>
          {!compact&&<div className="brand-stack">
            <span className="brand-name">DevVault</span>
            <span className="brand-sub">Control Center</span>
          </div>}
        </div>
        <button type="button" className="sidebar-search" onClick={()=>{setFind('');palette.current?.showModal()}} aria-label="Go to workspace page">
          <span className="sidebar-search-left">
            <Search size={14} strokeWidth={1.75} aria-hidden="true"/>
            {!compact && <span>Go to…</span>}
          </span>
          {!compact && <kbd className="sidebar-kbd">Ctrl K</kbd>}
        </button>
        {!compact&&<nav className="sidebar-nav" aria-label="Workspace">
          {navGroups.map(group=><div key={group.heading} className="nav-group">
            <div className="nav-group-label">{group.heading}</div>
            {group.items.map(({label,icon:Icon})=>
              <button type="button" key={label} aria-current={page===label?'page':undefined} onClick={()=>{setPage(label);if(window.matchMedia("(max-width:860px)").matches)setCompact(true)}}>
                <Icon size={16} strokeWidth={1.75} aria-hidden="true"/>
                <span>{label}</span>
              </button>)}
          </div>)}
        </nav>}
      </div>
      <div className="sidebar-footer">
        <button type="button" className="sidebar-toggle" aria-expanded={!compact} onClick={()=>setCompact(v=>!v)}>
          {compact ? <PanelLeftOpen size={16} strokeWidth={1.75} aria-hidden="true"/> : <PanelLeftClose size={16} strokeWidth={1.75} aria-hidden="true"/>}
          {!compact && <span>Hide navigation</span>}
        </button>
      </div>
    </aside>

    <div className="workspace-page">
      <header className="control-header">
        <div className="control-title">
          <span className="control-heading">{pageTitles[page] ?? page}</span>
          <span className="control-meta">Local workspace · 127.0.0.1</span>
        </div>
        <div className="header-right">
          <section className={`db-pill-light ${connected ? '' : 'is-warn'}`} aria-label="Database status">
            <span className={`status-dot ${connected ? 'ok' : 'warn'}`} aria-hidden="true"/>
            <h2 className="sr-only">Local PostgreSQL</h2>
            <button type="button" className="db-pill-btn" onClick={onCheckDb} disabled={dbStatus.startsWith('Checking')}>
              PostgreSQL: <span role="status">{dbStatus}</span>
            </button>
          </section>
          <span className="session-pill"><ShieldCheck size={14} strokeWidth={1.75} aria-hidden="true"/> 2FA Active</span>
          <button type="button" className="icon-btn" onClick={onToggleDark} aria-label={dark?'Light theme':'Dark theme'} title={dark?'Switch to light theme':'Switch to dark theme'}>
            {dark ? <Sun size={16} strokeWidth={1.75} aria-hidden="true"/> : <Moon size={16} strokeWidth={1.75} aria-hidden="true"/>}
          </button>
          <form key="logout" className="session-bar" onSubmit={submit}>
            <h2 className="sr-only">Owner account</h2>
            {message && <p role="alert">{message}</p>}
            <button className="btn-outline btn-sm" disabled={busy}>
              <Lock size={14} strokeWidth={1.75} aria-hidden="true"/> Lock and sign out
            </button>
          </form>
        </div>
      </header>

      <dialog ref={palette} aria-label="Go to workspace page">
        <label>Find a page<input autoFocus value={find} onChange={e=>setFind(e.target.value)} placeholder="Type a section name…"/></label>
        <div className="palette-list">{destinations.every(label=>!label.toLowerCase().includes(find.toLowerCase()))&&<p role="status">No matching pages.</p>}
          {destinations.filter(label=>label.toLowerCase().includes(find.toLowerCase())).map(label=>
            <button type="button" key={label} onClick={()=>{setPage(label);palette.current?.close()}}>{label}</button>)}
        </div>
        <button type="button" className="btn-outline" onClick={()=>palette.current?.close()}>Close</button>
      </dialog>

      <main id="workspace-content" tabIndex={-1} className="workspace-content">
        {page==='Dashboard'&&<Suspense fallback={<p role="status">Loading dashboard…</p>}><Dashboard onNavigate={setPage}/></Suspense>}
        {page==='Projects'&&<Projects csrf={csrf}/>}
        {page==='Technical assets'&&<Catalog csrf={csrf}/>}
        {page==='Tasks and documents'&&<Work csrf={csrf}/>}
        {page==='Vault'&&<Vault csrf={csrf}/>}
        {page==='Files'&&<Files csrf={csrf}/>}
        {page==='Security'&&<Security csrf={csrf} onLogout={()=>{setState('unauthenticated');setCsrf('')}}/>}
      </main>
    </div>
  </div>
}
