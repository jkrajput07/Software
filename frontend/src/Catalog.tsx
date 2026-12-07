import { GitBranch, PlugZap, Plus, Search, Trash2 } from 'lucide-react'
import { FormEvent, useEffect, useState } from 'react'
import ManifestReview from './ManifestReview'
import GithubImport from './GithubImport'

interface Asset {id?:string;revision?:number;name:string;details:Record<string,string>;projects:string[];credentials:string[];related:string[]}
const labels:Record<string,string>={technology:'Technologies',platform:'Platforms',email:'Email accounts',database:'Databases',domain:'Domains and hosting',repository:'Repositories'}
const empty=():Asset=>({name:'',details:{},projects:[],credentials:[],related:[]})

export default function Catalog({csrf}:{csrf:string}) {
  const [kind,setKind]=useState('technology')
  const [schema,setSchema]=useState<Record<string,string[]>>({})
  const [rows,setRows]=useState<Asset[]>([])
  const [projects,setProjects]=useState<{id:string;name:string}[]>([])
  const [draft,setDraft]=useState<Asset|null>(null)
  const [filter,setFilter]=useState('')
  const [page,setPage]=useState(0)
  const [revision,setRevision]=useState(0)
  const [error,setError]=useState('')
  const [activity,setActivity]=useState<{repo_id:string;rows:Record<string,string|number>[];text?:string;more:boolean}|null>(null)
  const [credentialOptions,setCredentialOptions]=useState<{id:string;title:string}[]>([])
  const [otherAssets,setOtherAssets]=useState<{id:string;name:string;kind:string}[]>([])
  async function choices(){
    try{
      const all=[]
      for(const k of Object.keys(labels)){
        for(let start=0;;start+=200){
          const r=await fetch('/api/v1/assets/'+k+'?limit=200&offset='+start)
          if(!r.ok)throw Error('Related assets unavailable')
          const batch=await r.json();all.push(...batch);if(batch.length<200)break
        }
      }
      setOtherAssets(all)
      const reply=await fetch('/api/v1/vault/entries')
      if(!reply.ok)throw Error('Unlock the vault to select credential references')
      setCredentialOptions(await reply.json());setError('')
    }catch(e){setError(e instanceof Error?e.message:'Choices unavailable')}
  }
  const [snapshot,setSnapshot]=useState<{id:string;repo_id:string;metadata:Record<string,string>}|null>(null)
  async function sync(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    const fields=new FormData(event.currentTarget)
    try{
      const response=await fetch('/api/v1/repositories/'+draft?.id+'/snapshots',{method:'POST',
        headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},
        body:JSON.stringify({owner:fields.get('owner'),repository:fields.get('repo'),credential_id:fields.get('credential')||null})})
      const result=await response.json()
      if(!response.ok)throw Error(result.detail)
      setSnapshot(result)
    }catch(e){setError(e instanceof Error?e.message:'Sync failed')}
  }
  useEffect(()=>{
    const abort=new AbortController()
    async function load(){
      const read=async(url:string)=>{const r=await fetch(url,{signal:abort.signal});if(!r.ok)throw Error('Unable to load catalog');return r.json()}
      const [structure,assets]=await Promise.all([read('/api/v1/assets/schema'),read('/api/v1/assets/'+kind+'?limit=25&offset='+page*25)])
      const allProjects=[]
      for(let offset=0;;offset+=200){
        const batch=await read('/api/v1/projects?limit=200&offset='+offset)
        allProjects.push(...batch)
        if(batch.length<200)break
      }
      setRows(assets);setSchema(structure);setProjects(allProjects);setError('')
    }
    void load().catch(e=>{if(!abort.signal.aborted)setError(e.message)})
    return ()=>abort.abort()
  },[kind,page,revision])
  async function commit(event:FormEvent,remove=false){
    event.preventDefault()
    if(!draft)return
    try{
      const {id,revision:version,name,details,projects,credentials,related}=draft
      if(remove&&!window.confirm('Delete '+name+' and its catalog links?'))return
      const response=await fetch('/api/v1/assets/'+kind+(id?'/'+id+'?revision='+version:''),{
        method:remove?'DELETE':id?'PUT':'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},
        body:remove?undefined:JSON.stringify({name,details,projects,credentials,related})})
      if(!response.ok)throw Error((await response.json()).detail)
      setDraft(null);setRevision(n=>n+1)
    }catch(e){setError(e instanceof Error?e.message:'Save failed')}
  }
  function switchKind(next:string){
    setKind(next);setDraft(null);setRows([]);setPage(0);setFilter('')
  }
  const visibleRows = filter.trim() ? rows.filter(r=>r.name.toLowerCase().includes(filter.trim().toLowerCase())) : rows

  return <article className="module-page module-assets">
    <h2 className="sr-only">Technical assets</h2>

    {/* Top Toolbar: 6 Sub-Catalog Tabs + Search */}
    <section className="filter-card">
      <div className="filter-top-row with-divider">
        <nav className="catalog-tabs" role="tablist" aria-label="Asset categories">
          {Object.entries(labels).map(([value,label])=><button type="button" role="tab" aria-selected={kind===value} key={value}
            className={`catalog-tab ${kind===value?'is-active':''}`} onClick={()=>switchKind(value)}>{label}</button>)}
        </nav>
        <button type="button" onClick={()=>setDraft(empty())}><Plus size={16} strokeWidth={1.75} aria-hidden="true"/> Add asset</button>
      </div>
      <div className="filter-top-row">
        <div className="list-search-wrap" style={{maxWidth:'448px'}}>
          <Search size={16} strokeWidth={1.75} className="list-search-icon" aria-hidden="true"/>
          <input type="search" value={filter} onChange={e=>setFilter(e.target.value)} placeholder={`Filter ${labels[kind].toLowerCase()} by name...`} aria-label={`Filter ${labels[kind].toLowerCase()}`}/>
        </div>
        <span className="micro-mono">{visibleRows.length ? `1–${visibleRows.length} of ${rows.length}` : '0'}</span>
      </div>
    </section>

    {kind==='repository'&&<section className="cc-card"><GithubImport csrf={csrf} onSaved={()=>setRevision(v=>v+1)}/></section>}
    {error&&<p role="alert">{error}</p>}

    <div className="projects-split">
      {/* Left: 310px Searchable Asset Cards */}
      <div className="detail-stack" style={{gap:'8px'}}>
        {visibleRows.length ? <ul className="card-stack-list">{visibleRows.map(row=>{
          const selected = draft?.id===row.id
          const tagLabel = row.details.provider || row.details.engine || row.details.category || kind.toUpperCase()
          const rightBadge = row.details.default_branch || row.details.visibility || ''
          return <li key={row.id} className={`card-stack-item ${selected?'is-selected':''}`} onClick={()=>setDraft(row)}>
            <div className="split-row-top">
              <span className={`code-chip ${selected?'code-chip-primary':''}`}>{String(tagLabel).toUpperCase()}</span>
              {rightBadge&&<span className={`status-chip ${selected?'tone-ok':'tone-info'}`}>{rightBadge}</span>}
            </div>
            <button type="button" className="entity-link" onClick={e=>{e.stopPropagation();setDraft(row)}}>{row.name}</button>
            <div className="split-row-sub">
              <span className="code-chip">{row.projects.length} {row.projects.length===1?'project':'projects'}</span>
              {row.details.languages&&<span>{row.details.languages}</span>}
            </div>
          </li>
        })}</ul> : <div className="cc-card"><p className="cc-empty">No assets in this catalog yet.</p></div>}

        {(page>0||rows.length>=25)&&<div className="pagination-row">
          <button type="button" className="btn-outline btn-sm" disabled={!page} onClick={()=>setPage(n=>n-1)}>Previous assets</button>
          <button type="button" className="btn-outline btn-sm" disabled={rows.length<25} onClick={()=>setPage(n=>n+1)}>Next assets</button>
        </div>}
      </div>

      {/* Right: Dynamic Schema-Based Asset Editor + Special Panels */}
      <div className="detail-stack">
        {draft ? <>
          <section className="cc-card cc-card-elevated">
            <form className="editor-form" onSubmit={commit}>
              <header className="editor-top-bar">
                <div className="editor-title-group">
                  <h3>{draft.id ? `${labels[kind]}: ${draft.name}` : `New ${labels[kind].toLowerCase()}`}</h3>
                  {draft.id&&<span className="pill-secure-sm">Saved record</span>}
                </div>
                {draft.id&&<button type="button" className="btn-danger-outline btn-sm" onClick={e=>void commit(e,true)}><Trash2 size={14} strokeWidth={1.75} aria-hidden="true"/> Delete</button>}
              </header>
              <label>Asset name<input required value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
              <div className="form-grid-2">
                {(schema[kind]||[]).map(key=><label key={key}>{key.replaceAll('_',' ')}<input value={draft.details[key]||''} onChange={e=>setDraft({...draft,details:{...draft.details,[key]:e.target.value}})}/></label>)}
              </div>
              <fieldset className="field-box"><legend>Linked projects</legend>
                <div className="check-grid">{projects.map(p=><label key={p.id} className="plain-check"><input type="checkbox" checked={draft.projects.includes(p.id)} onChange={e=>setDraft({...draft,projects:e.target.checked?[...draft.projects,p.id]:draft.projects.filter(id=>id!==p.id)})}/>{p.name}</label>)}</div>
              </fieldset>
              <details><summary>Related assets and credentials</summary>
                <div className="details-grid">
                  <button type="button" className="btn-outline btn-sm" onClick={choices}>Load choices</button>
                  <div className="check-grid">
                    {otherAssets.filter(a=>a.id!==draft.id).map(a=><label key={a.id} className="plain-check"><input type="checkbox" checked={draft.related.includes(a.id)} onChange={e=>setDraft({...draft,related:e.target.checked?[...draft.related,a.id]:draft.related.filter(i=>i!==a.id)})}/>{a.name} · {a.kind}</label>)}
                    {credentialOptions.map(c=><label key={c.id} className="plain-check"><input type="checkbox" checked={draft.credentials.includes(c.id)} onChange={e=>setDraft({...draft,credentials:e.target.checked?[...draft.credentials,c.id]:draft.credentials.filter(i=>i!==c.id)})}/>{c.title}</label>)}
                  </div>
                </div>
              </details>
              <footer className="editor-footer">
                <button type="button" className="btn-outline" onClick={()=>setDraft(null)}>Cancel</button>
                <button>Save asset</button>
              </footer>
            </form>
          </section>

          {kind==='database'&&draft.id&&<section className="cc-card">
            <form className="editor-form" onSubmit={async e=>{e.preventDefault()
              const credential_id=new FormData(e.currentTarget).get('credential')
              try{const r=await fetch('/api/v1/assets/database/'+draft.id+'/connection-test',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},body:JSON.stringify({credential_id})})
                const result=await r.json();if(!r.ok)throw Error(result.detail)
                setError(result.connected?'Read-only connection succeeded.':'Connection failed.')
              }catch(e){setError(e instanceof Error?e.message:'Connection test failed')}
            }}>
              <h3 className="cc-card-title-sm">PostgreSQL read-only connection probe</h3>
              <label>Connection test credential<select name="credential" required>{draft.credentials.map(id=><option key={id}>{id}</option>)}</select></label>
              <button className="btn-outline" disabled={!draft.credentials.length}><PlugZap size={16} strokeWidth={1.75} className="kpi-icon-emerald" aria-hidden="true"/> Allowlisted connection test</button>
            </form>
          </section>}

          {kind==='repository'&&draft.id&&<div className="form-grid-2">
            <section className="cc-card"><ManifestReview key={draft.id} id={draft.id} revision={draft.revision!} csrf={csrf} onSaved={()=>{setDraft(null);setRevision(v=>v+1)}}/></section>

            <section className="cc-card">
              <form className="editor-form" onSubmit={sync}>
                <header className="cc-card-head">
                  <h3 className="cc-card-title-sm" style={{display:'inline-flex',alignItems:'center',gap:'6px'}}><GitBranch size={15} strokeWidth={1.75} aria-hidden="true"/> GitHub Read-Only Metadata Sync</h3>
                  <span className="pill-secure-sm">Read-only</span>
                </header>
                <div className="form-grid-2">
                  <label>GitHub owner<input name="owner" required defaultValue={draft.details.owner||''}/></label>
                  <label>Repository name<input name="repo" required defaultValue={draft.name.split('/').at(-1)}/></label>
                </div>
                <label>Linked GitHub credential<select name="credential"><option value="">Public access</option>{draft.credentials.map(id=><option key={id}>{id}</option>)}</select></label>
                <button>Sync metadata</button>
              </form>
              {snapshot?.repo_id===draft.id&&<div className="subpanel"><dl style={{margin:0}}>{Object.entries(snapshot.metadata).map(([key,value])=>
                <div key={key} className="cc-mini-item"><dt className="cc-mini-key">{key}</dt><dd className="cc-mini-val" style={{margin:0}}>{draft.details[key]||'—'} → {value}</dd></div>)}</dl>
                <button type="button" onClick={async()=>{try{const r=await fetch('/api/v1/repositories/'+draft.id+'/snapshots/'+snapshot.id+'/apply',
                  {method:'POST',headers:{'X-CSRF-Token':csrf}});if(!r.ok)throw Error((await r.json()).detail)
                  setSnapshot(null);setDraft(null);setRevision(n=>n+1)
                }catch(e){setError(e instanceof Error?e.message:'Apply failed')}}}>Apply reviewed changes</button></div>}
            </section>
          </div>}

          {kind==='repository'&&draft.id&&<section className="cc-card">
            <form className="editor-form" onSubmit={async e=>{
              e.preventDefault();const values=Object.fromEntries(new FormData(e.currentTarget))
              try{const r=await fetch('/api/v1/repositories/'+draft.id+'/activity',{method:'POST',headers:{'X-CSRF-Token':csrf,'Content-Type':'application/json'},
                body:JSON.stringify({...values,page:Number(values.page),credential_id:values.credential_id||null})})
                const result=await r.json();if(!r.ok)throw Error(result.detail)
                setActivity({...result,repo_id:draft.id})
              }catch(e){setError(e instanceof Error?e.message:'Repository activity unavailable')}
            }}>
              <h3 className="cc-card-title-sm">Repository activity</h3>
              <div className="form-grid-3">
                <label>Owner<input name="owner" required defaultValue={draft.details.owner||''}/></label>
                <label>Repository<input name="repository" required defaultValue={draft.name.split('/').at(-1)}/></label>
                <label>Credential<select name="credential_id"><option value="">Public access</option>{draft.credentials.map(id=><option key={id}>{id}</option>)}</select></label>
                <label>Show<select name="section">{['branches','commits','releases','tags','issues','pulls','languages','tree','readme'].map(k=><option key={k}>{k}</option>)}</select></label>
                <label>Page<input type="number" name="page" min={1} max={10000} defaultValue={1}/></label>
              </div>
              <button className="btn-outline btn-sm">Read activity</button>
            </form>
            {activity&&activity.repo_id===draft.id&&<div className="activity-results">{activity.text!==undefined?<pre>{activity.text}</pre>:
              <ul className="cc-feed">{activity.rows.map((r,i)=><li key={i}>{Object.entries(r).map(([k,v])=>k+' · '+v).join(' | ')}</li>)}</ul>}{activity.more&&<p className="cc-empty">More records are available on the next page.</p>}</div>}
          </section>}
        </> : <section className="cc-card"><div className="empty-detail-state">
          <p className="empty-title">Select an asset to inspect or edit</p>
          <p className="cc-empty">Choose any item from the left {labels[kind].toLowerCase()} list, or click <strong>Add asset</strong> above.</p>
        </div></section>}
      </div>
    </div>
  </article>
}
