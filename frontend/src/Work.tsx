import { CheckSquare, History, Plus, Trash2, X } from 'lucide-react'
import { FormEvent, useEffect, useState } from 'react'
import {monthGrid} from './calendar'

interface Item{id?:string;revision?:number;title:string;body:string;priority:string;status:string;due_date:string|null;project_id:string|null;effort_minutes?:number|null;recurrence_days?:number|null;checklist?:{label:string;done:boolean}[];deployment?:Record<string,string>}
const blank=():Item=>({title:'',body:'',priority:'Normal',status:'Open',due_date:null,project_id:null})
const recordTypes=[{value:'task',label:'Tasks'},{value:'document',label:'Documents'},{value:'maintenance',label:'Maintenance'},{value:'deployment',label:'Deployments'}]
const viewModes=['List','Kanban','Calendar','By due date']

export default function Work({csrf}:{csrf:string}){
  const [kind,setKind]=useState('task')
  const [items,setItems]=useState<Item[]>([])
  const [draft,setDraft]=useState<Item|null>(null)
  const [versions,setVersions]=useState<{revision:number;title:string;body:string}[]>([])
  const [page,setPage]=useState(0)
  const [generation,setGeneration]=useState(0)
  const [error,setError]=useState('')
  const [view,setView]=useState('Kanban')
  const [projectFilter,setProjectFilter]=useState('')
  const [month,setMonth]=useState(()=>new Date().toLocaleDateString('sv-SE').slice(0,7))
  const [projects,setProjects]=useState<{id:string;name:string;code?:string}[]>([])
  useEffect(()=>{const abort=new AbortController()
    async function read(){
      const list=[]
      for(let offset=0;;offset+=200){
        const r=await fetch('/api/v1/projects?limit=200&offset='+offset,{signal:abort.signal})
        if(!r.ok)throw Error('Unable to load project choices')
        const batch=await r.json();list.push(...batch);if(batch.length<200)break
      }
      setProjects(list)
    }
    void read().catch(e=>{if(!abort.signal.aborted)setError(e.message)})
    return ()=>abort.abort()
  },[])
  useEffect(()=>{
    const controller=new AbortController()
    async function read(){
      const dates=monthGrid(month).filter((d):d is string=>d!==null)
      if(view==='Calendar'&&!dates.length){setItems([]);return}
      const range=view==='Calendar'?'&start='+dates[0]+'&end='+dates[dates.length-1]:''
      const values:Item[]=[]
      for(let offset=view==='Calendar'?0:page*50;;offset+=50){
        const r=await fetch('/api/v1/work/'+kind+'?offset='+offset+range,{signal:controller.signal})
        if(!r.ok)throw Error('Unable to load records')
        const batch=await r.json();values.push(...batch)
        if(view!=='Calendar'||batch.length<50)break
      }
      setItems(values);setError('')
    }
    void read().catch(e=>{if(!controller.signal.aborted)setError(e.message)})
    return ()=>controller.abort()
  },[kind,page,generation,view,month])
  async function save(event:FormEvent,remove=false){
    event.preventDefault()
    if(!draft)return
    const {id,revision,title,body,priority,status,due_date,project_id}=draft
    if(remove&&!window.confirm('Delete '+title+' and its history?'))return
    try{
      const r=await fetch('/api/v1/work/'+kind+(id?'/'+id+'?revision='+revision:''),{
        method:remove?'DELETE':id?'PUT':'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},
        body:remove?undefined:JSON.stringify({title,body,priority,status,due_date,project_id,
          effort_minutes:draft.effort_minutes,recurrence_days:draft.recurrence_days,checklist:draft.checklist,deployment:draft.deployment})})
      if(!r.ok)throw Error((await r.json()).detail)
      setDraft(null);setVersions([]);setGeneration(n=>n+1)
    }catch(e){setError(e instanceof Error?e.message:'Save failed')}
  }
  async function history(){
    if(!draft?.id)return
    try{const r=await fetch('/api/v1/work/document/'+draft.id+'/versions')
      if(!r.ok)throw Error('Unable to load versions')
      setVersions(await r.json())
    }catch(e){setError(e instanceof Error?e.message:'Request failed')}
  }
  const projectMap = Object.fromEntries(projects.map(p=>[p.id,p.code||p.name]))
  const filteredItems = projectFilter ? items.filter(i=>i.project_id===projectFilter) : items
  const groups = view==='Calendar'?[]:view==='Kanban'?['Open','In progress','Complete']:view==='By due date'?[...new Set(filteredItems.map(i=>i.due_date||'Unscheduled'))]:['']

  return <article className="module-page module-tasks">
    <h2 className="sr-only">Tasks and documents</h2>

    {/* Top Toolbar */}
    <section className="toolbar-card">
      <div className="toolbar-filters">
        <div className="seg-group" role="tablist" aria-label="Record type">
          {recordTypes.map(t=><button type="button" role="tab" aria-selected={kind===t.value} key={t.value}
            className={`seg-btn ${kind===t.value?'is-active':''}`}
            onClick={()=>{setKind(t.value);setPage(0);setDraft(null);setVersions([])}}>{t.label}</button>)}
        </div>
        <div className="seg-group" role="group" aria-label="View mode">
          {viewModes.map(v=><button type="button" key={v} className={`seg-btn seg-subtle ${view===v?'is-active':''}`}
            onClick={()=>setView(v)}>{v}</button>)}
        </div>
        {view==='Calendar'&&<label className="inline-select">Month<input type="month" value={month} onChange={e=>setMonth(e.target.value)}/></label>}
      </div>
      <div className="toolbar-filters" style={{gap:'8px'}}>
        <select aria-label="Filter by project" value={projectFilter} onChange={e=>setProjectFilter(e.target.value)}>
          <option value="">All projects</option>
          {projects.map(p=><option key={p.id} value={p.id}>{p.code ? `${p.code} · ${p.name}` : p.name}</option>)}
        </select>
        <button type="button" onClick={()=>{setDraft(blank());setVersions([])}}><Plus size={16} strokeWidth={1.75} aria-hidden="true"/> New {kind}</button>
      </div>
    </section>

    {error&&<p role="alert">{error}</p>}

    {view==='Calendar'&&<section className="cc-card"><div className="calendar-grid">
      {['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=><strong key={d} className="cal-head">{d}</strong>)}
      {monthGrid(month).map((day,i)=><div key={i} className="cal-cell">{day&&<><time dateTime={day}>{Number(day.slice(-2))}</time>
      {filteredItems.filter(row=>row.due_date===day).map(row=><button type="button" className="cal-event" key={row.id} onClick={()=>setDraft(row)}>{row.title}</button>)}</>}</div>)}
    </div></section>}

    {view!=='Calendar'&&<div className={view==='Kanban' ? 'kanban-board' : 'detail-stack'}>
      {groups.map(group=>{
        const groupItems = filteredItems.filter(row=>!group||(view==='Kanban'?row.status===group:(row.due_date||'Unscheduled')===group))
        return <section key={group||'all'} className={view==='Kanban' ? 'kanban-col' : 'cc-card'}>
          {group&&<header className="kanban-col-head">
            <span className="kanban-col-title">{group.toUpperCase()}</span>
            <span className="count-pill">{groupItems.length}</span>
          </header>}
          {groupItems.length ? <ul className="kanban-list">{groupItems.map(row=>{
            const doneCount = row.checklist?.filter(c=>c.done).length ?? 0
            const totalCount = row.checklist?.length ?? 0
            const selected = draft?.id===row.id
            return <li key={row.id} className={selected?'is-selected':''} onClick={()=>{setDraft(row);setVersions([])}}>
              <div className="split-row-top">
                <span className={`pill-priority prio-${row.priority.toLowerCase()}`}>{row.priority}</span>
                {row.recurrence_days&&<span className="micro-mono">Every {row.recurrence_days}d</span>}
              </div>
              <button type="button" className="entity-link" onClick={e=>{e.stopPropagation();setDraft(row);setVersions([])}}>{row.title}</button>
              <div className="kanban-card-meta">
                {view!=='Kanban'&&<span className="pill-status">{row.status}</span>}
                {row.project_id&&projectMap[row.project_id]&&<span className={`code-chip ${selected?'code-chip-primary':''}`}>{projectMap[row.project_id]}</span>}
                {row.due_date&&<span>{row.due_date}</span>}
                {totalCount>0&&<span className="kanban-checklist-chip"><CheckSquare size={12} strokeWidth={1.75} className={doneCount===totalCount?'kpi-icon-emerald':undefined} aria-hidden="true"/> {doneCount}/{totalCount}</span>}
              </div>
            </li>})}</ul> : <p className="cc-empty">No records.</p>}
        </section>
      })}
    </div>}

    {(page>0||items.length>=50)&&<div className="pagination-row">
      <button type="button" className="btn-outline btn-sm" disabled={!page} onClick={()=>setPage(n=>n-1)}>Previous records</button>
      <button type="button" className="btn-outline btn-sm" disabled={items.length<50} onClick={()=>setPage(n=>n+1)}>Next records</button>
    </div>}

    {/* Bottom Split Detail Panel: Task & Checklist Detail */}
    {draft&&<section className="cc-card detail-pane">
      <form className="editor-form" onSubmit={save}>
        <header className="editor-top-bar">
          <div className="editor-title-group">
            <h3>{draft.id ? 'Task & checklist detail' : `New ${kind}`}</h3>
          </div>
          {draft.revision&&<span className="micro-mono">Rev {draft.revision}</span>}
        </header>
        <div className={(kind==='task'||kind==='maintenance') ? 'task-editor-split' : 'detail-stack'}>
          <div className="detail-stack" style={{gap:'12px'}}>
            <label>Record title<input required value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/></label>
            <label>{kind==='document'?'Description (Markdown)':'Description (Markdown)'}<textarea rows={3} className="mono-input" value={draft.body} onChange={e=>setDraft({...draft,body:e.target.value})}/></label>
            <div className="form-grid-3">
              <label>Linked project<select value={draft.project_id||''} onChange={e=>setDraft({...draft,project_id:e.target.value||null})}><option value="">Unassigned</option>{projects.map(p=><option key={p.id} value={p.id}>{p.code ? `${p.code} · ${p.name}` : p.name}</option>)}</select></label>
              <label>Status<select value={draft.status} onChange={e=>setDraft({...draft,status:e.target.value})}>{['Open','In progress','Complete'].map(s=><option key={s}>{s}</option>)}</select></label>
              <label>Priority<select value={draft.priority} onChange={e=>setDraft({...draft,priority:e.target.value})}>{['Low','Normal','High'].map(s=><option key={s}>{s}</option>)}</select></label>
              <label>Due date<input type="date" className="mono-input" value={draft.due_date||''} onChange={e=>setDraft({...draft,due_date:e.target.value||null})}/></label>
              {(kind==='task'||kind==='maintenance')&&<>
                <label>Effort (minutes)<input type="number" className="mono-input" min={0} value={draft.effort_minutes??''} onChange={e=>setDraft({...draft,effort_minutes:e.target.value?Number(e.target.value):null})}/></label>
                <label>Repeat after days<input type="number" className="mono-input" min={1} max={36500} value={draft.recurrence_days??''} onChange={e=>setDraft({...draft,recurrence_days:e.target.value?Number(e.target.value):null})}/></label>
              </>}
            </div>
            {kind==='deployment'&&<div className="form-grid-2">{['version','environment','repository','branch','commit','platform','url','date','status','rollback_notes'].map(k=><label key={k}>Deployment {k.replaceAll('_',' ')}<input value={draft.deployment?.[k]||''} onChange={e=>setDraft({...draft,deployment:{...draft.deployment,[k]:e.target.value}})}/></label>)}</div>}
          </div>

          {(kind==='task'||kind==='maintenance')&&<div className="subpanel">
            <div className="subpanel-head">
              <h4 className="subpanel-title">Checklist ({(draft.checklist||[]).filter(c=>c.done).length}/{(draft.checklist||[]).length})</h4>
              <button type="button" className="btn-link-sm" onClick={()=>setDraft({...draft,checklist:[...(draft.checklist||[]),{label:'',done:false}]})}><Plus size={14} strokeWidth={1.75} aria-hidden="true"/> Add checklist item</button>
            </div>
            <div className="checklist-stack">{(draft.checklist||[]).map((c,i)=><div key={i} className="checklist-row">
              <input type="checkbox" aria-label={'Complete item '+(i+1)} checked={c.done} onChange={e=>setDraft({...draft,checklist:draft.checklist?.map((v,j)=>j===i?{...v,done:e.target.checked}:v)})}/>
              <input className={c.done ? 'is-done' : undefined} aria-label={'Checklist item '+(i+1)} value={c.label} required maxLength={240} onChange={e=>setDraft({...draft,checklist:draft.checklist?.map((v,j)=>j===i?{...v,label:e.target.value}:v)})}/>
              <button type="button" className="icon-btn-subtle" aria-label="Remove item" onClick={()=>setDraft({...draft,checklist:draft.checklist?.filter((_,j)=>j!==i)})}><X size={16} strokeWidth={1.75} aria-hidden="true"/></button>
            </div>)}</div>
          </div>}
        </div>

        <footer className="editor-footer editor-footer-between">
          <div>
            {draft.id&&<button type="button" className="btn-danger-outline" onClick={e=>void save(e,true)}><Trash2 size={14} strokeWidth={1.75} aria-hidden="true"/> Delete {kind}</button>}
          </div>
          <div className="editor-actions">
            {draft.id&&kind==='document'&&<button type="button" className="btn-outline" onClick={history}><History size={14} strokeWidth={1.75} aria-hidden="true"/> View versions</button>}
            <button type="button" className="btn-outline" onClick={()=>setDraft(null)}>Cancel</button>
            <button>Save {kind}</button>
          </div>
        </footer>
        {versions.map(v=><details key={v.revision}><summary>Revision {v.revision} · {v.title}</summary><pre>{v.body}</pre></details>)}
      </form>
    </section>}
  </article>
}
