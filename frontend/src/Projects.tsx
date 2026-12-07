import { ChevronLeft, ChevronRight, Copy, History, Plus, Star, Trash2 } from 'lucide-react'
import { FormEvent, useEffect, useState } from 'react'
import CustomFields from './CustomFields'
import ProjectSections from './ProjectSections'

const categories:Record<string,string[]> = {
  Website:['Domain','CMS','CMS version','Hosting','DNS','SSL','Analytics','SEO','CDN','Registrar'],
  'Web app':['Frontend','Backend','APIs','Authentication','Database','Cache','Storage','CI/CD','Docker','Build command','Run command','Test command'],
  Desktop:['Language','Framework','Operating system','Executable','Installer','Requirements','License','Updates'],
  Mobile:['Platform','Package ID','SDK','Build version','Store URLs','Backend'],
  'AI/ML':['Model','Architecture','Dataset','License','Classes','Training parameters','Hardware','Weights','Precision','Recall','F1','mAP','Inference speed','Experiments'],
  'Data entry':['Source','Destination','Formats','Total records','Completed records','Pending records','Rejected records','Duplicate records','Accuracy','Progress','Validation','Files','Deadline'],
  'SAP/ERP':['System','Release','Client','Package','CDS','ABAP classes','Services','OData','Fiori','Forms','Communication arrangements','Roles','Catalogs','Transports'],
  API:['Endpoints','Methods','Schemas','Authentication','API version','Rate limits','OpenAPI documentation'],
  Database:['Engine','Engine version','Schema','Tables','ORM','Migration details','Backup details'],
  Automation:['Runtime','Trigger','Schedule','Input','Output','Dependencies','Execution history'],
  'UI/UX':['Tools','Tool version','Files','Prototype','Typography','Palette','Assets','Design system'],Other:[]
}
const quickCategories = ['All','Web app','API','AI/ML','SAP/ERP','Website','Mobile','Database']
const common=['Description','Purpose','Organization','Owner','Priority','Version','Environment','Local folder','Development URL','Testing URL','Staging URL','Production URL','Documentation URL','Start date','Completion date','Deployment date','Maintenance date','Cost','Currency','Notes','Issues','Improvements']
type Project={id?:string;revision?:number;name:string;code:string;category:string;status:string;archived:boolean;favorite:boolean;details:Record<string,unknown>;tags?:string[];related?:string[]}
const blank=():Project=>({name:'',code:'',category:'Web app',status:'Active',archived:false,favorite:false,details:{}})

function statusTone(status:string){
  const s = status.toLowerCase()
  if(s.includes('active')||s.includes('live')||s.includes('complete')) return 'tone-ok'
  if(s.includes('maint')||s.includes('pause')||s.includes('hold')) return 'tone-warn'
  return 'tone-info'
}

export default function Projects({csrf}:{csrf:string}){
  const [rows,setRows]=useState<Project[]>([])
  const [draft,setDraft]=useState<Project|null>(null)
  const [archive,setArchive]=useState(false)
  const [catFilter,setCatFilter]=useState('All')
  const [page,setPage]=useState(0)
  const [refresh,setRefresh]=useState(0)
  const [message,setMessage]=useState('')
  const [loading,setLoading]=useState(false)
  const [sort,setSort]=useState('name')
  const [onlyFavorites,setOnlyFavorites]=useState(false)
  const [history,setHistory]=useState<{revision:number;recorded_at:string;snapshot:Project}[]>([])
  useEffect(()=>{
    const abort=new AbortController()
    setLoading(true);setMessage('')
    const catParam = catFilter==='All' ? '' : '&category='+encodeURIComponent(catFilter)
    fetch('/api/v1/projects?archived='+archive+'&limit=25&offset='+page*25+'&sort='+sort+(onlyFavorites?'&favorite=true':'')+catParam,{signal:abort.signal})
      .then(async r=>{if(!r.ok)throw Error('Could not load projects');setRows(await r.json())})
      .catch(e=>{if(!abort.signal.aborted)setMessage(e.message)})
      .finally(()=>{if(!abort.signal.aborted)setLoading(false)})
    return ()=>abort.abort()
  },[archive,page,refresh,sort,onlyFavorites,catFilter])
  useEffect(()=>{setHistory([])},[draft?.id])
  async function save(event:FormEvent){
    event.preventDefault()
    if(!draft)return
    const {id,revision,code,name,category,status,archived,favorite,details}=draft
    try {
      const r=await fetch('/api/v1/projects'+(id?'/'+id+'?revision='+revision:''),{method:id?'PUT':'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},body:JSON.stringify({code,name,category,status,archived,favorite,details,tags:draft.tags,related:draft.related})})
      if(!r.ok)throw Error((await r.json()).detail)
      setDraft(null);setRefresh(x=>x+1)
    } catch(e){setMessage(e instanceof Error?e.message:'Save failed')}
  }
  const catFields = categories[draft?.category||''] || []
  const extraCommon = common.filter(k=>!catFields.includes(k))

  return <article className="module-page module-projects">
    <h2 className="sr-only">Projects</h2>

    <section className="filter-card">
      <div className="filter-top-row">
        <div className="filter-left">
          <button type="button" onClick={()=>setDraft(blank())}><Plus size={16} strokeWidth={1.75} aria-hidden="true"/> New project</button>
          <label className="plain-check"><input type="checkbox" checked={archive} onChange={e=>{setArchive(e.target.checked);setPage(0)}}/>Archived projects</label>
          <label className="plain-check"><input type="checkbox" checked={onlyFavorites} onChange={e=>{setOnlyFavorites(e.target.checked);setPage(0)}}/>Favorites only</label>
        </div>
        <div className="filter-right">
          <label className="inline-select">Sort:
            <select aria-label="Sort projects" value={sort} onChange={e=>{setSort(e.target.value);setPage(0)}}>
              <option value="modified_at">Modification date</option>
              <option value="name">Name</option>
              <option value="created_at">Creation date</option>
            </select>
          </label>
          <div className="pager-compact">
            <span className="pager-label">{rows.length ? `${page*25+1}–${page*25+rows.length}` : '0'}</span>
            <button type="button" className="pager-btn" disabled={!page} onClick={()=>setPage(p=>p-1)} aria-label="Previous page"><ChevronLeft size={14} strokeWidth={1.75} aria-hidden="true"/></button>
            <button type="button" className="pager-btn" disabled={rows.length<25} onClick={()=>setPage(p=>p+1)} aria-label="Next page"><ChevronRight size={14} strokeWidth={1.75} aria-hidden="true"/></button>
          </div>
        </div>
      </div>
      <div className="cat-pills" role="group" aria-label="Filter by category">
        {quickCategories.map(cat=><button type="button" key={cat} className={`cat-pill ${catFilter===cat?'is-active':''}`}
          onClick={()=>{setCatFilter(cat);setPage(0)}}>{cat}</button>)}
      </div>
    </section>

    {message&&<p role="alert">{message}</p>}

    <div className="projects-split">
      {/* Left Column: 310px Individual Project Cards */}
      <div>
        {loading ? <div className="cc-card"><p role="status" className="cc-empty">Loading projects…</p></div> :
          rows.length ? <ul className="card-stack-list">{rows.map(p=>{
            const selected = draft?.id===p.id
            return <li key={p.id} className={`card-stack-item ${selected?'is-selected':''}`} onClick={()=>setDraft(p)}>
              <div className="split-row-top">
                <span className={`code-chip ${selected?'code-chip-primary':''}`}>{p.code}</span>
                <div className="split-row-icons">
                  {p.favorite&&<Star size={14} strokeWidth={1.75} className="star-filled" aria-hidden="true"/>}
                  <span className={`status-chip ${statusTone(p.status)}`}>{p.status}</span>
                </div>
              </div>
              <button type="button" className="entity-link" onClick={e=>{e.stopPropagation();setDraft(p)}}>{p.name}</button>
              <div className="split-row-sub">
                <span>{p.category}</span>
                <button type="button" className="icon-btn-subtle" title="Duplicate project" aria-label="Duplicate project"
                  onClick={e=>{e.stopPropagation();setDraft({...p,id:undefined,revision:undefined,code:'',name:p.name+' (copy)'})}}>
                  <Copy size={14} strokeWidth={1.75} aria-hidden="true"/>
                </button>
              </div>
            </li>
          })}</ul> : <div className="cc-card"><p className="cc-empty">No projects on this page.</p></div>}
      </div>

      {/* Right Column: Project Editor & Linked Records */}
      <section className="cc-card cc-card-elevated detail-pane">
        {draft ? <form className="editor-form" onSubmit={save}>
          <header className="editor-top-bar">
            <div className="editor-title-group">
              <h3>{draft.id ? `Edit project: ${draft.name}` : 'New project'}</h3>
              {draft.code&&<span className="code-chip code-chip-primary">{draft.code}</span>}
            </div>
            <div className="editor-top-actions">
              {draft.id&&<>
                <button type="button" className="btn-outline btn-sm" onClick={async()=>{try{const r=await fetch('/api/v1/projects/'+draft.id+'/versions');if(!r.ok)throw Error('History unavailable');setHistory(await r.json())}catch(e){setMessage(e instanceof Error?e.message:'History unavailable')}}}><History size={14} strokeWidth={1.75} aria-hidden="true"/> View project history{draft.revision?` (Rev ${draft.revision})`:''}</button>
                <button type="button" className="btn-outline btn-sm" onClick={()=>setDraft({...draft,id:undefined,revision:undefined,code:'',name:draft.name+' (copy)'})}><Copy size={14} strokeWidth={1.75} aria-hidden="true"/> Duplicate</button>
                <button type="button" className="btn-danger-outline btn-sm" onClick={async()=>{if(!window.confirm('Delete '+draft.name+' and its project history?'))return
                  try{const r=await fetch('/api/v1/projects/'+draft.id+'?revision='+draft.revision,{method:'DELETE',headers:{'X-CSRF-Token':csrf}})
                  if(!r.ok)throw Error((await r.json()).detail);setDraft(null);setRefresh(v=>v+1)}catch(e){setMessage(e instanceof Error?e.message:'Delete failed')}}}><Trash2 size={14} strokeWidth={1.75} aria-hidden="true"/> Delete project</button>
              </>}
            </div>
          </header>

          <div className="form-grid-4">
            <label>Code<input required className="mono-input" value={draft.code} onChange={e=>setDraft({...draft,code:e.target.value})}/></label>
            <label className="col-span-2">Project name<input required value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
            <label>Status<input required value={draft.status} onChange={e=>setDraft({...draft,status:e.target.value})}/></label>
          </div>

          <div className="form-grid-cat-tags">
            <label>Category<input list="project-categories" required value={draft.category} onChange={e=>setDraft({...draft,category:e.target.value})}/></label>
            <label>Project tags<input value={(draft.tags||[]).join(',')} placeholder="internal, react, postgres" onChange={e=>setDraft({...draft,tags:e.target.value?e.target.value.split(','):[]})}/></label>
            <div className="inline-checks">
              {(['favorite','archived'] as const).map(k=><label key={k} className="plain-check"><input type="checkbox" checked={draft[k]} onChange={e=>setDraft({...draft,[k]:e.target.checked})}/>{k}</label>)}
            </div>
          </div>
          <datalist id="project-categories">{Object.keys(categories).map(c=><option key={c}>{c}</option>)}</datalist>

          {catFields.length>0&&<div className="subpanel">
            <div className="subpanel-head">
              <h4 className="subpanel-title">Category-specific details · {draft.category}</h4>
              <span className="micro-mono">{catFields.length} fields</span>
            </div>
            <div className="form-grid-3">
              {catFields.map(k=><label key={k}>{k}<input value={String(draft.details[k]??'')} onChange={e=>setDraft({...draft,details:{...draft.details,[k]:e.target.value}})}/></label>)}
            </div>
          </div>}

          <details className="subpanel-details"><summary>Common project details (URLs, dates, cost, notes)</summary>
            <div className="form-grid-3 details-grid">
              {extraCommon.map(k=><label key={k}>{k}<input value={String(draft.details[k]??'')} onChange={e=>setDraft({...draft,details:{...draft.details,[k]:e.target.value}})}/></label>)}
            </div>
          </details>

          <CustomFields stored={draft.details.custom_fields} onChange={custom_fields=>setDraft({...draft,details:{...draft.details,custom_fields}})}/>

          {rows.length>1&&<details className="subpanel-details"><summary>Related projects</summary>
            <div className="check-grid">{rows.filter(p=>p.id&&p.id!==draft.id).map(p=><label key={p.id} className="plain-check"><input type="checkbox" checked={(draft.related||[]).includes(p.id!)} onChange={e=>setDraft({...draft,related:e.target.checked?[...(draft.related||[]),p.id!]:(draft.related||[]).filter(id=>id!==p.id)})}/>{p.name}</label>)}</div>
          </details>}

          {draft.id&&<ProjectSections id={draft.id}/>}

          <footer className="editor-footer">
            <button type="button" className="btn-outline btn-lg" onClick={()=>setDraft(null)}>Cancel</button>
            <button className="btn-lg">Save project</button>
          </footer>
          {history.map(v=><details key={v.revision}><summary>Revision {v.revision} · {new Date(v.recorded_at).toLocaleString()}</summary><pre>{JSON.stringify(v.snapshot,null,2)}</pre></details>)}
        </form> : <div className="empty-detail-state">
          <p className="empty-title">Select a project to inspect or edit</p>
          <p className="cc-empty">Choose any project from the left catalog, or click <strong>New project</strong> above to create one.</p>
        </div>}
      </section>
    </div>
  </article>
}
