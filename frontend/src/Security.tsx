import { ShieldCheck } from 'lucide-react'
import { FormEvent, useEffect, useRef, useState } from 'react'

interface SecurityData {
  remaining_recovery_codes:number
  sessions:{public_id:string;current:boolean;verified:boolean;touched:string}[]
  events:{action:string;happened_at:string}[]
}

function eventTone(action:string){
  if(action.includes('failed')||action.includes('revoked')||action.includes('reveal')) return 'tone-warn'
  if(action.includes('verified')||action.includes('backup')||action.includes('unlocked')||action.includes('unlock')) return 'tone-ok'
  return 'tone-info'
}

export default function Security({csrf,onLogout}:{csrf:string;onLogout:()=>void}){
  const [data,setData]=useState<SecurityData|null>(null)
  const [refresh,setRefresh]=useState(0)
  const [error,setError]=useState('')
  const [prefs,setPrefs]=useState<{idle_minutes:number;timezone:string;currency:string;date_format:string;notifications:boolean}|null>(null)
  const [matrix,setMatrix]=useState<boolean[][]|null>(null)
  const [codes,setCodes]=useState<string[]>([])
  const [owner,setOwner]=useState<{username:string;email:string}|null>(null)
  const canvas=useRef<HTMLCanvasElement>(null)
  useEffect(()=>{
    if(!matrix||!canvas.current)return
    const ctx=canvas.current.getContext('2d')
    if(!ctx)return
    ctx.fillStyle='white';ctx.fillRect(0,0,matrix.length*4,matrix.length*4);ctx.fillStyle='black'
    matrix.forEach((row,y)=>row.forEach((on,x)=>{if(on)ctx.fillRect(x*4,y*4,4,4)}))
  },[matrix])
  useEffect(()=>{
    const abort=new AbortController()
    fetch('/api/v1/auth/security',{signal:abort.signal}).then(async r=>{if(!r.ok)throw Error('Security details unavailable');setData(await r.json())})
      .catch(e=>{if(!abort.signal.aborted)setError(e.message)})
    fetch('/api/v1/auth/preferences',{signal:abort.signal}).then(async r=>{if(!r.ok)throw Error('Preferences unavailable');setPrefs(await r.json())})
      .catch(e=>{if(!abort.signal.aborted)setError(e.message)})
    fetch('/api/v1/auth/me',{signal:abort.signal}).then(async r=>{if(!r.ok)throw Error('Profile unavailable');setOwner(await r.json())})
      .catch(e=>{if(!abort.signal.aborted)setError(e.message)})
    return ()=>abort.abort()
  },[refresh])
  async function send(path:string,method:string,body?:unknown){
    const response=await fetch('/api/v1/auth/'+path,{method,headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},body:body===undefined?undefined:JSON.stringify(body)})
    const result=await response.json()
    if(!response.ok)throw Error(result.detail||'Request failed')
    return result
  }
  async function password(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    const form=event.currentTarget
    const fields=new FormData(form)
    if(fields.get('replacement')!==fields.get('confirm')){setError('Password confirmation differs');return}
    try{await send('password','POST',{current:fields.get('current'),replacement:fields.get('replacement')});form.reset();onLogout()}
    catch(e){setError(e instanceof Error?e.message:'Request failed')}
  }
  if(codes.length)return <article className="module-page"><section className="cc-card">
    <h2 className="cc-card-title-sm">Save your recovery codes</h2>
    <p className="cc-helper">Store these single-use codes offline before signing in again.</p>
    <pre>{codes.join('\n')}</pre>
    <button onClick={()=>{setCodes([]);onLogout()}}>Saved · return to sign-in</button>
  </section></article>

  return <article className="module-page module-security">
    <h2 className="sr-only">Security center</h2>

    {/* Top Security Posture Banner */}
    {data&&<section className="posture-banner">
      <div className="posture-pills">
        <span className="pill-secure"><ShieldCheck size={16} strokeWidth={1.75} aria-hidden="true"/> MFA Enabled (TOTP)</span>
        <span className="posture-pill-mono">Unused recovery codes: {data.remaining_recovery_codes}</span>
        <span className="posture-pill-mono">Active sessions: {data.sessions.length}</span>
      </div>
      <span className="session-pill">Backup encryption: Active (v2 Chunked)</span>
    </section>}

    {error&&<p role="alert">{error}</p>}

    {/* 2-Column Settings Grid */}
    <div className="security-grid">
      {/* Left Column */}
      <div className="detail-stack">
        {data&&<section className="cc-card">
          <h2 className="cc-card-title-sm">Active sessions</h2>
          <div className="detail-stack" style={{gap:'8px'}}>
            {data.sessions.map(s=><div key={s.public_id} className="session-row-card">
              <div style={{display:'flex',flexDirection:'column',gap:'2px'}}>
                <span className="subpanel-title">{s.current?'Current browser session (127.0.0.1)':'Secondary browser session (127.0.0.1)'}</span>
                <span className="micro-mono" style={s.current ? {color:'var(--emerald)'} : undefined}>
                  {s.current ? 'This session · Current' : `${s.verified?'Authenticated':'Awaiting MFA'} · ${new Date(s.touched).toISOString().slice(0,16).replace('T',' ')}`}
                </span>
              </div>
              {!s.current ? <button type="button" className="btn-danger-outline btn-sm" onClick={async()=>{try{await send('sessions/'+s.public_id,'DELETE');setRefresh(v=>v+1)}catch(e){setError(e instanceof Error?e.message:'Request failed')}}}>Revoke session</button> : <span className="micro-mono">HTTP-only</span>}
            </div>)}
          </div>
        </section>}

        <section className="cc-card cc-card-elevated">
          <h2 className="cc-card-title-sm">Change login password</h2>
          <form className="editor-form" onSubmit={password} style={{gap:'10px'}}>
            <label>Current password<input type="password" name="current" className="mono-input" placeholder="Current password" required autoComplete="current-password"/></label>
            <label>New password<input type="password" name="replacement" className="mono-input" placeholder="New password (min 15 chars)" minLength={15} required autoComplete="new-password"/></label>
            <label>Confirm new password<input type="password" name="confirm" className="mono-input" placeholder="Confirm new password" required autoComplete="new-password"/></label>
            <button>Change password and sign out</button>
          </form>
        </section>

        <section className="cc-card cc-card-elevated">
          <header className="cc-micro-head">
            <h2 className="cc-card-title-sm">Replace authenticator</h2>
            <span className="micro-mono">{matrix ? 'Step 2 of 2' : 'Step 1 of 2'}</span>
          </header>
          <details><summary>Replace authenticator</summary>
            <form className="editor-form details-grid" onSubmit={async e=>{
              e.preventDefault();const form=e.currentTarget
              try{const result=await send(matrix?'factor-change/confirm':'factor-change','POST',Object.fromEntries(new FormData(form)))
                form.reset();setMatrix(result.matrix||null);if(result.recovery_codes)setCodes(result.recovery_codes)
              }catch(e){setError(e instanceof Error?e.message:'Authenticator update failed')}
            }}>{matrix?<div className="qr-step-grid"><div className="qr-frame"><canvas ref={canvas} width={matrix.length*4} height={matrix.length*4} aria-label="Scan this code in the new authenticator"/></div>
              <div className="detail-stack" style={{flex:1,gap:'10px'}}><p className="cc-helper">Scan the local TOTP QR code and enter the 6-digit verification code to rotate your authenticator and regenerate recovery codes.</p>
                <label>New authenticator code<input name="code" className="mono-input" placeholder="6-digit verification code" required autoComplete="one-time-code"/></label>
                <button>Confirm and replace recovery codes</button>
              </div></div>:<>
              <label>Confirm login password<input name="current" type="password" className="mono-input" required autoComplete="current-password"/></label>
              <button>Set up new authenticator</button></>}
            </form>
          </details>
        </section>
      </div>

      {/* Right Column */}
      <div className="detail-stack">
        {prefs&&<section className="cc-card cc-card-elevated">
          <h2 className="cc-card-title-sm">Workspace preferences</h2>
          <form className="editor-form" onSubmit={async e=>{e.preventDefault();try{await send('preferences','PUT',prefs);window.dispatchEvent(new Event('devvault-preferences'));setError('Preferences saved.')}catch(e){setError(e instanceof Error?e.message:'Save failed')}}} style={{gap:'12px'}}>
            <div className="form-grid-2">
              <label>Auto-lock (minutes)<input type="number" className="mono-input" min={1} max={60} required value={prefs.idle_minutes} onChange={e=>setPrefs({...prefs,idle_minutes:Number(e.target.value)})}/></label>
              <label>Time zone<input required value={prefs.timezone} onChange={e=>setPrefs({...prefs,timezone:e.target.value})}/></label>
              <label>Default currency<input required className="mono-input" pattern="[A-Z]{3}" value={prefs.currency} onChange={e=>setPrefs({...prefs,currency:e.target.value.toUpperCase()})}/></label>
              <label>Date format<select className="mono-input" value={prefs.date_format} onChange={e=>setPrefs({...prefs,date_format:e.target.value})}>{['YYYY-MM-DD','DD/MM/YYYY','MM/DD/YYYY'].map(f=><option key={f}>{f}</option>)}</select></label>
            </div>
            <label className="plain-check"><input type="checkbox" checked={prefs.notifications} onChange={async e=>{
              const enabled=e.target.checked
              if(enabled&&(!('Notification' in window)||await Notification.requestPermission()!=='granted')){
                setError('Allow notifications in this browser to enable reminders.');return
              }
              setPrefs({...prefs,notifications:enabled})
            }}/>Show local reminder notifications</label>
            <button>Save preferences</button>
          </form>
        </section>}

        {owner&&<section className="cc-card cc-card-elevated">
          <h2 className="cc-card-title-sm">Owner profile</h2>
          <details><summary>Owner profile</summary>
            <form className="editor-form details-grid" onSubmit={async e=>{
              e.preventDefault();const form=e.currentTarget
              try{setOwner(await send('me','PUT',Object.fromEntries(new FormData(form))));form.reset();setError('Profile saved.')}
              catch(e){setError(e instanceof Error?e.message:'Profile update failed')}
            }} style={{gap:'12px'}}>
              <div className="form-grid-2">
                <label>Username<input name="username" className="mono-input" required defaultValue={owner.username}/></label>
                <label>Email<input name="email" type="email" required defaultValue={owner.email}/></label>
              </div>
              <label>Profile confirmation password<input name="current" type="password" className="mono-input" placeholder="Enter current password to confirm" required autoComplete="current-password"/></label>
              <button className="btn-outline">Save profile</button>
            </form>
          </details>
        </section>}

        {data&&<section className="cc-card cc-card-elevated">
          <header className="cc-micro-head">
            <h2 className="cc-card-title-sm">Recent security events audit log</h2>
            <span className="micro-mono">Secrets redacted</span>
          </header>
          <div className="table-wrap"><table>
            <thead><tr><th scope="col">Timestamp</th><th scope="col">Action</th></tr></thead>
            <tbody>{data.events.map((e,i)=><tr key={i}>
              <td className="text-mono-sm" style={{color:'var(--muted)'}}>{new Date(e.happened_at).toISOString().slice(0,16).replace('T',' ')}</td>
              <td><span className={`status-chip ${eventTone(e.action)}`}>{e.action.replaceAll('_',' ')}</span></td>
            </tr>)}</tbody>
          </table></div>
        </section>}
      </div>
    </div>
  </article>
}
