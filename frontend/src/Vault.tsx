import { Copy, Eye, Key, KeyRound, Lock, RefreshCw, Search, ShieldAlert, Star, Trash2 } from 'lucide-react'
import { FormEvent, useEffect, useRef, useState } from 'react'

interface Entry { id: string; title: string; category: string; tags:string[]; projects:string[]; favorite:boolean; archived:boolean; expires_on:string|null; rotation_days:number|null }

export default function Vault({csrf}: {csrf:string}) {
  const [entries,setEntries] = useState<Entry[] | null>(null)
  const [error,setError] = useState('')
  const [archived,setArchived] = useState(false)
  const [query,setQuery] = useState('')
  const [catFilter,setCatFilter] = useState('All')
  const [generatedPw,setGeneratedPw] = useState('')
  const [recovery,setRecovery]=useState('')
  const [projects,setProjects]=useState<{id:string;name:string}[]>([])
  const [checks,setChecks]=useState<{id:string;weak:boolean;reused:boolean}[]>([])
  const [revealed,setRevealed] = useState<{id:string;value:string}|null>(null)
  const generation = useRef(0)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    const hide = () => { generation.current++; setRevealed(null); setRecovery('') }
    document.addEventListener('visibilitychange',hide)
    return () => { mounted.current=false; generation.current++; document.removeEventListener('visibilitychange',hide) }
  },[])
  useEffect(() => {
    if (!revealed) return
    const timer = window.setTimeout(() => setRevealed(null),10000)
    return () => clearTimeout(timer)
  },[revealed])
  useEffect(()=>{
    if(!recovery)return
    const timer=window.setTimeout(()=>setRecovery(''),60000)
    return ()=>clearTimeout(timer)
  },[recovery])
  async function request(path:string,method='GET',body?:unknown) {
    const response = await fetch('/api/v1/vault/'+path,{method,headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},
      body:body === undefined ? undefined : JSON.stringify(body),cache:'no-store'})
    const data = await response.json()
    if (!response.ok) {
      if ([401,423].includes(response.status)) { setEntries(null); setRevealed(null) }
      throw Error(data.detail || 'Vault request failed')
    }
    return data
  }
  async function action(work:()=>Promise<void>) {
    setError('')
    try { await work() } catch (e) {setError(e instanceof Error ? e.message : 'Request failed')}
  }
  function unlock(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const passphrase = new FormData(form).get('passphrase')
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null
    form.reset()
    void action(async()=>{
      if(submitter?.value==='initialize') await request('initialize','POST',{passphrase})
      await request('unlock','POST',{passphrase})
      setEntries(await request('entries'))
      const choices=[]
      for(let offset=0;;offset+=200){
        const reply=await fetch('/api/v1/projects?limit=200&offset='+offset)
        if(!reply.ok)throw Error('Project choices unavailable')
        const batch=await reply.json();choices.push(...batch);if(batch.length<200)break
      }
      setProjects(choices);setChecks([])
    })
  }
  function create(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form=event.currentTarget
    const values=Object.fromEntries(new FormData(form))
    void action(async()=>{
      const fields = Object.fromEntries(Object.entries(values).filter(([k,v])=>!['title','category'].includes(k) && v!==''))
      await request('entries','POST',{title:values.title, category:values.category, fields})
      form.reset(); setEntries(await request('entries'))
    })
  }
  async function reveal(entry:Entry) {
    const active=++generation.current
    setRevealed(null)
    const fields=await request('entries/'+entry.id+'/reveal','POST')
    if(mounted.current && active===generation.current && !document.hidden)
      setRevealed({id:entry.id,value:typeof fields.secret==='string' ? fields.secret : JSON.stringify(fields)})
  }

  const categories = entries ? ['All',...new Set(entries.map(e=>e.category))] : ['All']
  const filteredEntries = (entries||[]).filter(entry=>{
    if(entry.archived!==archived) return false
    if(catFilter!=='All' && entry.category!==catFilter) return false
    if(query.trim()){
      const q = query.trim().toLowerCase()
      return entry.title.toLowerCase().includes(q) || entry.category.toLowerCase().includes(q) || entry.tags.some(t=>t.toLowerCase().includes(q))
    }
    return true
  })

  return <article className="module-page module-vault">
    <h2 className="sr-only">Encrypted vault</h2>

    {entries===null ? <div className="vault-locked-grid">
      <section className="cc-card">
        <header className="cc-card-head">
          <h2>Unlock encrypted vault</h2>
        </header>
        <p className="cc-helper">Enter your vault master passphrase (minimum 15 characters, separate from login password) to decrypt secrets in memory.</p>
        <form className="editor-form" onSubmit={unlock}>
          <label>Vault master passphrase<input name="passphrase" className="mono-input" type="password" placeholder="Vault master passphrase..." minLength={15} required autoComplete="off"/></label>
          <div className="editor-actions">
            <button>Unlock vault</button>
            <button className="btn-outline" value="initialize">Create vault</button>
          </div>
        </form>
      </section>

      <section className="cc-card">
        <header className="cc-card-head">
          <h2>Recover vault access</h2>
        </header>
        <p className="cc-helper">Restore your AES-256-GCM master key using a 64-character offline recovery key. Using a recovery key consumes it.</p>
        <form className="editor-form" onSubmit={e=>{
          e.preventDefault();const form=e.currentTarget;const fields=new FormData(form)
          void action(async()=>{await request('recover','POST',Object.fromEntries(fields));form.reset();setError('Vault recovered. Unlock with your new passphrase.')})
        }}>
          <label>Offline recovery key<input name="recovery_key" className="mono-input" type="password" placeholder="64-character offline recovery key" required minLength={64} maxLength={64}/></label>
          <label>New master passphrase<input name="replacement" className="mono-input" type="password" placeholder="Minimum 15 characters" required minLength={15}/></label>
          <button className="btn-outline">Restore with recovery key</button>
        </form>
      </section>
    </div> : <>
      {/* Top Action Bar */}
      <section className="toolbar-card">
        <div className="toolbar-filters">
          <button type="button" className="btn-danger-outline btn-sm" onClick={()=>void action(async()=>{generation.current++;setRecovery('');setRevealed(null);await request('lock','POST');setEntries(null)})}><Lock size={14} strokeWidth={1.75} aria-hidden="true"/> Lock vault</button>
          <label className="plain-check"><input type="checkbox" checked={archived} onChange={e=>setArchived(e.target.checked)}/>Show archived credentials</label>
          <button type="button" className="btn-outline btn-sm" onClick={()=>void action(async()=>setChecks(await request('password-check','POST')))}><ShieldAlert size={14} strokeWidth={1.75} className="kpi-icon-amber" aria-hidden="true"/> Check password strength and reuse</button>
        </div>
        <span className="pill-secure"><KeyRound size={14} strokeWidth={1.75} aria-hidden="true"/> AES-256-GCM Lease Active</span>
      </section>

      {/* Collapsible Vault Keys Strip */}
      <section className="vault-keys-strip">
        <details key="key-management" style={{border:0,padding:0,background:'transparent'}}>
          <summary style={{display:'flex',alignItems:'center',gap:'8px'}}>
            <Key size={14} strokeWidth={1.75} className="kpi-icon-emerald" aria-hidden="true"/>
            <span>Vault keys · Master key rotation &amp; offline recovery</span>
            <span className="micro-mono" style={{marginLeft:'auto'}}>Argon2id · AES-256-GCM</span>
          </summary>
          <form className="editor-form details-grid" onSubmit={e=>{
            e.preventDefault();const form=e.currentTarget;const values=new FormData(form)
            const operation=((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement).value
            if(operation==='rotate'&&!window.confirm('Rotate the encryption key and invalidate the existing offline recovery key?'))return
            void action(async()=>{
              const result=await request(operation,'POST',Object.fromEntries(values));form.reset();setRecovery('')
              if(result.recovery_key)setRecovery(result.recovery_key)
              if(result.locked){setEntries(null);setRevealed(null)}
            })
          }}>
            <div className="form-grid-2">
              <label>Current master passphrase<input type="password" name="passphrase" className="mono-input" required minLength={15}/></label>
              <label>Replacement passphrase for passphrase changes<input type="password" name="replacement" className="mono-input" minLength={15}/></label>
            </div>
            <div className="editor-actions">
              <button className="btn-outline btn-sm" value="passphrase">Change master passphrase</button>
              <button className="btn-outline btn-sm" value="recovery-key">Generate offline recovery key</button>
              <button className="btn-danger-outline btn-sm" value="rotate"><RefreshCw size={14} strokeWidth={1.75} aria-hidden="true"/> Rotate master encryption key</button>
            </div>
          </form>
          {recovery&&<div className="recovery-box details-grid"><span>Save this key offline: <output className="mono-output">{recovery}</output></span> <button type="button" className="btn-outline btn-sm" onClick={()=>setRecovery('')}>Hide key</button></div>}
        </details>
      </section>

      {/* 2-Column Workspace (7/5 Split) */}
      <div className="vault-grid">
        {/* Left: Searchable Credential List */}
        <div className="detail-stack" style={{gap:'12px'}}>
          <div className="vault-search-card">
            <div className="list-search-wrap">
              <Search size={16} strokeWidth={1.75} className="list-search-icon" aria-hidden="true"/>
              <input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search credentials by title, tag, or project..." aria-label="Search credentials"/>
            </div>
            <select aria-label="Filter credentials by category" value={catFilter} onChange={e=>setCatFilter(e.target.value)}>
              {categories.map(c=><option key={c} value={c}>{c==='All'?'All categories':c}</option>)}
            </select>
          </div>

          {filteredEntries.length ? <div className="detail-stack" style={{gap:'8px'}}>{filteredEntries.map(entry=>{
            const isRevealed = revealed?.id===entry.id
            return <article key={entry.id} className={`vault-entry-card ${isRevealed?'is-selected':''}`}>
              <div className="vault-row-top">
                <div className="entity-main">
                  <Star size={16} strokeWidth={1.75} className={entry.favorite ? 'star-filled' : undefined} style={entry.favorite ? undefined : {color:'var(--muted)'}} aria-hidden="true"/>
                  <h3 className="subpanel-title">{entry.title}</h3>
                  <span className="code-chip code-chip-primary">{entry.category}</span>
                  {checks.some(c=>c.id===entry.id&&c.weak)&&<span className="pill-warn"><ShieldAlert size={12} aria-hidden="true"/> Weak</span>}
                  {checks.some(c=>c.id===entry.id&&c.reused)&&<span className="pill-warn"><ShieldAlert size={12} aria-hidden="true"/> Reused</span>}
                </div>
                <div className="entity-meta">
                  {entry.rotation_days&&<span className="pill-warn text-mono-sm">Rotates {entry.rotation_days}d</span>}
                  {entry.expires_on&&<span className="pill-danger">Exp {entry.expires_on}</span>}
                </div>
              </div>

              {isRevealed ? <div className="secret-reveal-bar">
                <output className="mono-output">{revealed.value}</output>
                <div className="editor-actions">
                  <span className="pill-warn">Auto-hides in 10s</span>
                  <button type="button" className="btn-sm" onClick={()=>void action(()=>navigator.clipboard.writeText(revealed.value))}><Copy size={14} strokeWidth={1.75} aria-hidden="true"/> Copy</button>
                </div>
              </div> : <div className="secret-mask-bar">
                <span className="text-mono-md" style={{color:'var(--muted)'}}>••••••••••••••••••••••••••••</span>
                <button type="button" className="btn-outline btn-sm" onClick={()=>void action(()=>reveal(entry))}><Eye size={14} strokeWidth={1.75} aria-hidden="true"/> Reveal (10s)</button>
              </div>}

              <details className="vault-settings"><summary>Credential settings</summary>
                <form className="editor-form details-grid" onSubmit={event=>{
                  event.preventDefault()
                  const values=new FormData(event.currentTarget)
                  void action(async()=>{
                    await request('entries/'+entry.id+'/metadata','PUT',{
                      favorite:values.has('favorite'),archived:values.has('archived'),projects:[...entry.projects.filter(id=>!projects.some(p=>p.id===id)),...values.getAll('project')],
                      tags:String(values.get('tags')).split(','),expires_on:values.get('expires')||null,
                      rotation_days:values.get('days')?Number(values.get('days')):null})
                    setEntries(await request('entries'))
                  })
                }}>
                  <div className="form-grid-2">
                    <label>Tags<input name="tags" defaultValue={entry.tags.join(', ')}/></label>
                    <label>Expiry date<input name="expires" type="date" className="mono-input" defaultValue={entry.expires_on||''}/></label>
                    <label>Rotation interval in days<input name="days" type="number" className="mono-input" min={1} max={36500} defaultValue={entry.rotation_days||''}/></label>
                    <label>Linked projects<select multiple name="project" defaultValue={entry.projects}>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
                  </div>
                  <div className="checkbox-row">
                    <label className="plain-check"><input name="favorite" type="checkbox" defaultChecked={entry.favorite}/>Favorite</label>
                    <label className="plain-check"><input name="archived" type="checkbox" defaultChecked={entry.archived}/>Archive credential</label>
                  </div>
                  <button>Save settings</button>
                </form>
                <form className="editor-form details-grid" onSubmit={e=>{e.preventDefault();const form=e.currentTarget;const values=new FormData(form)
                  void action(async()=>{await request('entries/'+entry.id+'/field','PATCH',{name:values.get('field'),value:values.get('value'),credential_rotated:values.has('rotated')})
                    form.reset();setRevealed(null);setEntries(await request('entries'))})
                }}>
                  <div className="form-grid-2">
                    <label>Field to update<input name="field" defaultValue="secret" required maxLength={100}/></label>
                    <label>New field value<input type="password" name="value" className="mono-input" required autoComplete="off"/></label>
                  </div>
                  <label className="plain-check"><input type="checkbox" name="rotated"/>Record credential rotation today</label>
                  <div className="editor-actions">
                    <button>Update encrypted field</button>
                    <button type="button" className="btn-danger-outline btn-sm" onClick={()=>{if(window.confirm('Permanently delete '+entry.title+'?'))void action(async()=>{
                      await request('entries/'+entry.id,'DELETE');setRevealed(null);setEntries(await request('entries'))
                    })}}><Trash2 size={14} strokeWidth={1.75} aria-hidden="true"/> Delete credential</button>
                  </div>
                </form>
              </details>
            </article>
          })}</div> : <div className="cc-card"><p className="cc-empty">No credentials match this view.</p></div>}
        </div>

        {/* Right Column: Add Credential + Strong Password Generator */}
        <div className="detail-stack">
          <section className="cc-card">
            <h2 className="cc-card-title-sm">+ Add credential</h2>
            <form className="editor-form credential-create" onSubmit={create} style={{gap:'12px'}}>
              <label>Title<input name="title" placeholder="e.g. stripe_live_secret_key" required maxLength={200}/></label>
              <label>Category<input name="category" placeholder="API Key, Database, SSH / TLS..." required maxLength={80}/></label>
              <label>Secret<input type="password" name="secret" className="mono-input" placeholder="Enter secret value..." required autoComplete="off"/></label>
              <details><summary>Account details</summary>
                <div className="form-grid-2 details-grid">{['platform','email','url','username','notes'].map(field=><label key={field}>{field}<input name={field} autoComplete="off"/></label>)}</div>
              </details>
              <div className="filter-top-row" style={{paddingTop:'4px'}}>
                <button type="button" className="btn-outline" onClick={event=>{const form=event.currentTarget.form;void action(async()=>{
                  const generated=await request('generate','POST')
                  const input=form?.elements.namedItem('secret')
                  if(input instanceof HTMLInputElement)input.value=generated.password
                })}}>Generate password</button>
                <button>Save credential</button>
              </div>
            </form>
          </section>

          <section className="cc-card">
            <header className="cc-micro-head">
              <h2 className="cc-card-title-sm">Strong password generator</h2>
              <span className="pill-secure-sm text-mono-sm">32-char CSPRNG</span>
            </header>
            <div className="pw-display-box" aria-label="Generated strong password">
              {generatedPw || <span style={{color:'var(--muted)'}}>Click Generate…</span>}
            </div>
            <div className="pw-gen-actions">
              <button type="button" className="btn-outline" onClick={()=>void action(async()=>{const r=await request('generate','POST');setGeneratedPw(r.password)})}><RefreshCw size={14} strokeWidth={1.75} aria-hidden="true"/> Generate</button>
              <button type="button" disabled={!generatedPw} onClick={()=>void action(()=>navigator.clipboard.writeText(generatedPw))}><Copy size={14} strokeWidth={1.75} aria-hidden="true"/> Copy</button>
            </div>
          </section>
        </div>
      </div>
    </>}
    {error && <p role="alert">{error}</p>}
  </article>
}
