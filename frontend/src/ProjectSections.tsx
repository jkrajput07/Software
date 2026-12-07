import {useEffect,useState} from 'react'

const tabs={technology:'Technologies',repository:'Repositories',dependencies:'Dependencies',platform:'Platforms',
  email:'Emails',database:'Databases',credentials:'Credentials',domain:'Domains',deployment:'Deployments',
  maintenance:'Maintenance',task:'Tasks',files:'Files',document:'Documentation',activity:'Activity'}

export default function ProjectSections({id}:{id:string}){
  const [section,setSection]=useState('technology')
  const [page,setPage]=useState(0)
  const [rows,setRows]=useState<{id:string;name:string;updated:string}[]>([])
  const [status,setStatus]=useState('')
  useEffect(()=>{
    const controller=new AbortController()
    setStatus('Loading…')
    fetch('/api/v1/projects/'+id+'/sections/'+section+'?offset='+page*50,{signal:controller.signal}).then(async r=>{
      if(!r.ok)throw Error('Linked records unavailable')
      setRows(await r.json());setStatus('')
    }).catch(e=>{if(!controller.signal.aborted)setStatus(e.message)})
    return ()=>controller.abort()
  },[id,section,page])
  return <section className="subpanel-plain">
    <div className="linked-tabs" role="tablist" aria-label="Linked project sections">
      {Object.entries(tabs).map(([value,label])=><button type="button" role="tab" aria-selected={section===value} key={value}
        className={`linked-tab ${section===value?'is-active':''}`} onClick={()=>{setSection(value);setPage(0)}}>{label}</button>)}
    </div>
    {status?<p role="status" className="cc-empty">{status}</p>:rows.length?<div className="linked-cards-grid">
      {rows.map((r,i)=><div key={r.id+i} className="linked-mini-card">
        <strong className="linked-mini-title">{r.name}</strong>
        <span className="micro-mono">{new Date(r.updated).toISOString().slice(0,10)}</span>
      </div>)}
    </div>:<p className="cc-empty">No linked {tabs[section as keyof typeof tabs].toLowerCase()} on this page.</p>}
    {(page>0||rows.length>=50)&&<div className="pagination-row">
      <button type="button" className="btn-outline btn-sm" disabled={!page} onClick={()=>setPage(n=>n-1)}>Previous linked records</button>
      <button type="button" className="btn-outline btn-sm" disabled={rows.length<50} onClick={()=>setPage(n=>n+1)}>Next linked records</button>
    </div>}
  </section>
}
