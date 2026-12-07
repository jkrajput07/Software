import { lazy, Suspense, useEffect, useState } from 'react'
import {
  AlertTriangle, CheckCircle2, CheckSquare, ChevronsUpDown, FileSpreadsheet, FileText,
  FolderKanban, Printer, Server, Table
} from 'lucide-react'
import WorkspaceSearch from './WorkspaceSearch'
const TrendChart=lazy(()=>import('./TrendChart'))
let lastReminder=''
type Counts={projects:number;last_backup:string|null;repo_activity:{name:string;captured_at:string}[];assets:Record<string,number>;tasks:Record<string,number>;categories:Record<string,number>;technology_usage:Record<string,number>;creation_trend:Record<string,number>;costs:Record<string,string>;upcoming_tasks:{id:string;title:string;due_date:string}[]}

export default function Dashboard({onNavigate}:{onNavigate:(page:string)=>void}){
  const [data,setData]=useState<Counts|null>(null)
  const [analytics,setAnalytics]=useState(true)
  const [error,setError]=useState('')
  const [report,setReport]=useState('projects')
  const [dueReady,setDueReady]=useState(false)
  const [due,setDue]=useState<{id:string;title:string;kind:string;due_date:string}[]>([])
  useEffect(()=>{const abort=new AbortController()
    fetch('/api/v1/dashboard',{signal:abort.signal}).then(async r=>{if(!r.ok)throw Error('Dashboard unavailable');setData(await r.json())})
      .catch(e=>{if(!abort.signal.aborted)setError(e.message)})
    fetch('/api/v1/reminders',{signal:abort.signal}).then(async r=>{
      if(!r.ok)throw Error('Reminders unavailable')
      const list=await r.json();setDue(list);setDueReady(true)
      if(list.length&&'Notification' in window&&Notification.permission==='granted'){
        const preferences=await fetch('/api/v1/auth/preferences',{signal:abort.signal})
        if(preferences.ok&&(await preferences.json()).notifications){
          const marker=new Date().toLocaleDateString()+'-'+list.length
          if(marker!==lastReminder){new Notification('DevVault reminders',{body:list.length+' items are due or approaching their due dates.',tag:'devvault-reminders'});lastReminder=marker}
        }
      }
    })
      .catch(e=>{if(!abort.signal.aborted)setError(e.message)})
    return ()=>abort.abort()
  },[])

  const totalAssets = data ? Object.values(data.assets).reduce((a,b)=>a+b,0) : 0
  const openTasks = data ? (data.tasks.Open||0)+(data.tasks['In progress']||0) : 0

  return <article className="dashboard-article">
    <h2 className="sr-only">Dashboard</h2>

    {data&&<>
      <div className="cc-grid">
        {/* Card 1: SYSTEM OVERVIEW */}
        <section className="cc-card cc-dash-card">
          <header className="cc-micro-head">
            <h2 className="micro-title" style={{margin:0}}>SYSTEM OVERVIEW</h2>
            <span className="micro-mono">PG 16</span>
          </header>
          <dl className="kpi-grid">
            <div className="kpi-tile">
              <div className="kpi-tile-top">
                <dd>{data.projects}</dd>
                <FolderKanban size={16} strokeWidth={1.75} className="kpi-icon-cobalt" aria-hidden="true"/>
              </div>
              <dt>Active projects</dt>
            </div>
            <div className="kpi-tile">
              <div className="kpi-tile-top">
                <dd>{totalAssets}</dd>
                <Server size={16} strokeWidth={1.75} className="kpi-icon-cobalt" aria-hidden="true"/>
              </div>
              <dt>Technical assets</dt>
            </div>
            <div className="kpi-tile">
              <div className="kpi-tile-top">
                <dd>{openTasks}</dd>
                <CheckSquare size={16} strokeWidth={1.75} className={openTasks > 0 ? 'kpi-icon-amber' : 'kpi-icon-emerald'} aria-hidden="true"/>
              </div>
              <dt>Open tasks</dt>
            </div>
          </dl>
          <div className="backup-strip">
            <span className="backup-strip-left">
              <CheckCircle2 size={16} strokeWidth={1.75} aria-hidden="true"/>
              <span>Last verified backup</span>
            </span>
            <span className="backup-strip-time">{data.last_backup ? new Date(data.last_backup).toISOString().slice(0,16).replace('T',' ') : 'None'}</span>
          </div>
          <div className="dash-section-block dash-section-asset">
            <span className="micro-sub">Asset breakdown</span>
            {Object.keys(data.assets).length>0 ? <div className="cc-mini-list">
              {Object.entries(data.assets).map(([k,n])=><div key={k} className="cc-mini-item">
                <span className="cc-mini-key">{k}</span>
                <span className="cc-mini-val">{n}</span>
              </div>)}
            </div> : <p className="cc-empty">No assets recorded yet.</p>}
          </div>
        </section>

        {/* Card 2: HEALTH, TASKS & REMINDERS */}
        <section className="cc-card cc-dash-card">
          <header className="cc-micro-head">
            <h2 className="micro-title" style={{margin:0}}>HEALTH, TASKS &amp; REMINDERS</h2>
            {dueReady && due.length > 0 && <span className="pill-danger">{due.length} {due.length===1?'alert':'alerts'}</span>}
          </header>

          {!dueReady && !error ? <p role="status" className="cc-empty">Loading reminders…</p> :
            due.length>0 ? <div className="dash-alert-box">
              <div className="dash-alert-head">
                <AlertTriangle size={16} strokeWidth={1.75} aria-hidden="true"/>
                <span>Due within 30 days and overdue</span>
              </div>
              <ul className="dash-alert-list">
                {due.map(item=>{
                  const destination=item.kind.startsWith('Credential')?'Vault':['task','maintenance'].includes(item.kind)?'Tasks and documents':'Technical assets'
                  return <li key={item.id+item.kind}>
                    <button type="button" className="alert-item-link" onClick={()=>onNavigate(destination)}>{item.title}</button>
                    <span className="alert-item-due">{item.due_date}</span>
                  </li>
                })}
              </ul>
            </div> : <p className="cc-ok-note">All tracked renewals, credentials, and schedules are healthy.</p>}

          <div className="dash-section-block">
            <span className="micro-sub">Upcoming scheduled tasks</span>
            {data.upcoming_tasks.length>0 ? <ul className="dash-task-list">
              {data.upcoming_tasks.map(t=><li key={t.id}>
                <span className="feed-title">{t.title}</span>
                <span className="feed-badge">{t.due_date}</span>
              </li>)}
            </ul> : <p className="cc-empty">No upcoming tasks scheduled.</p>}
          </div>

          <div className="dash-section-block dash-section-bottom">
            <span className="micro-sub">Repository activity</span>
            {data.repo_activity.length>0 ? <ul className="repo-mini-list">
              {data.repo_activity.map((r,i)=><li key={i}>
                <span className="repo-mini-name">{r.name}</span>
                <span className="feed-meta">{new Date(r.captured_at).toISOString().slice(0,10)}</span>
              </li>)}
            </ul> : <p className="cc-empty">No recent repository snapshots.</p>}
          </div>
        </section>

        {/* Card 3: REPORTS & EXPORTS */}
        <section className="cc-card cc-dash-card">
          <header className="cc-micro-head">
            <h2 className="micro-title" style={{margin:0}}>REPORTS &amp; EXPORTS</h2>
            <span className="micro-mono">16 datasets</span>
          </header>
          <label className="cc-field">Report dataset
            <select aria-label="Report" value={report} onChange={e=>setReport(e.target.value)}>
              {['projects','assets','technologies','repositories','dependencies','platforms','emails','databases','domains','costs','maintenance','history','tasks','rotation','security','backups'].map(r=><option key={r}>{r}</option>)}
            </select>
          </label>
          <nav className="export-grid-2" aria-label="Report downloads">
            <a className="export-btn export-primary" download href={'/api/v1/exports/'+report+'.csv'}>
              <FileSpreadsheet size={14} strokeWidth={1.75} aria-hidden="true"/> Export CSV
            </a>
            <a className="export-btn" download href={'/api/v1/exports/'+report+'.xlsx'}>
              <Table size={14} strokeWidth={1.75} aria-hidden="true"/> Export XLSX
            </a>
            <a className="export-btn" download href={'/api/v1/exports/'+report+'.pdf'}>
              <FileText size={14} strokeWidth={1.75} aria-hidden="true"/> Export PDF
            </a>
            <button type="button" className="export-btn" onClick={()=>window.print()}>
              <Printer size={14} strokeWidth={1.75} aria-hidden="true"/> Print dashboard
            </button>
          </nav>
          <div className="dash-section-block dash-section-bottom" style={{gap:'8px'}}>
            <span className="micro-sub">Recorded costs by currency</span>
            {Object.keys(data.costs).length>0 ? <div className="cc-cost-pills">
              {Object.entries(data.costs).map(([currency,value],idx)=><p key={currency} className={`cost-pill ${idx===0?'is-primary':''}`}>
                <span>{currency}</span> <span>{value}</span>
              </p>)}
            </div> : <p className="cc-empty">No recurring costs recorded.</p>}
          </div>
        </section>
      </div>

      {/* Middle Row: Collapsible ANALYTICS Card */}
      <section className="cc-card">
        <header className="analytics-head">
          <div className="analytics-head-left">
            <h2 className="micro-title" style={{margin:0}}>ANALYTICS</h2>
            <span className="micro-muted">Workspace creation velocity &amp; stack distribution</span>
          </div>
          <button type="button" className="btn-outline btn-sm" onClick={()=>setAnalytics(v=>!v)}>
            <ChevronsUpDown size={14} strokeWidth={1.75} aria-hidden="true"/>
            <span>{analytics ? 'Collapse' : 'Expand'}</span>
          </button>
        </header>
        {analytics&&<div className="analytics-split">
          <div className="chart-box">
            <Suspense fallback={<p role="status" className="cc-empty">Loading chart…</p>}><TrendChart values={data.creation_trend}/></Suspense>
          </div>
          <div className="bars-grid">
            {([
              {label:'Projects by category', values:data.categories, color:''},
              {label:'Technology usage', values:data.technology_usage, color:'is-emerald'},
              {label:'Tasks by status', values:data.tasks, color:'status'},
            ] as const).map(({label,values,color})=>{
              const maxVal = Math.max(1, ...Object.values(values))
              return <div key={label} className="bar-group-clean">
                <h3>{label}</h3>
                {Object.keys(values).length ? <div className="bar-group-list">{Object.entries(values).map(([k,n])=>{
                  const barTone = color === 'status'
                    ? (k.toLowerCase().includes('complete') ? 'is-emerald' : k.toLowerCase().includes('open') ? 'is-amber' : '')
                    : color
                  const pct = Math.max(6, Math.round((n / maxVal) * 100))
                  return <div key={k} className="bar-stack-row">
                    <div className="bar-stack-top">
                      <span className="bar-label">{k}</span>
                      <span className="bar-count">{n}</span>
                    </div>
                    <div className="progress-track" role="progressbar" aria-valuenow={n} aria-valuemin={0} aria-valuemax={maxVal} aria-label={k}>
                      <div className={`progress-fill ${barTone}`} style={{width: `${pct}%`}}/>
                    </div>
                  </div>
                })}</div> : <p className="cc-empty">No records yet.</p>}
              </div>
            })}
          </div>
        </div>}
      </section>
    </>}

    {/* Bottom Row: GLOBAL WORKSPACE SEARCH */}
    <section className="cc-card">
      <WorkspaceSearch/>
    </section>

    {error&&<p role="alert">{error}</p>}
  </article>
}
