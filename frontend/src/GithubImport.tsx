import { Download, Search } from 'lucide-react'
import {FormEvent,useEffect,useState} from 'react'
interface Platform{id:string;name:string;details:Record<string,string>;credentials:string[]}
interface Candidate{owner:string;repository:string;visibility:string}
export default function GithubImport({csrf,onSaved}:{csrf:string;onSaved:()=>void}){
  const [accounts,setAccounts]=useState<Platform[]>([])
  const [account,setAccount]=useState('')
  const [credential,setCredential]=useState('')
  const [owner,setOwner]=useState('')
  const [rows,setRows]=useState<Candidate[]>([])
  const [page,setPage]=useState(1)
  const [more,setMore]=useState(false)
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  useEffect(()=>{const controller=new AbortController()
    async function load(){
      const all=[]
      for(let offset=0;;offset+=200){
        const r=await fetch('/api/v1/assets/platform?limit=200&offset='+offset,{signal:controller.signal})
        if(!r.ok)throw Error('Unable to read platform accounts')
        const batch:Platform[]=await r.json()
        all.push(...batch.filter(p=>p.details.provider?.toLowerCase()==='github'))
        if(batch.length<200)break
      }
      setAccounts(all)
    }
    void load().catch(e=>{if(!controller.signal.aborted)setMessage(e.message)})
    return ()=>controller.abort()
  },[])
  async function post(path:string,fields:Record<string,unknown>){
    const r=await fetch('/api/v1/repositories/github/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},
      body:JSON.stringify({...fields,platform_id:account||null,credential_id:credential||null})})
    const result=await r.json()
    if(!r.ok)throw Error(typeof result.detail==='string'?result.detail:'Unable to read repository')
    return result
  }
  async function list(e:FormEvent,next:number){
    e.preventDefault();setBusy(true);setMessage('')
    try{const result=await post('discover',{owner,page:next});setRows(result.rows);setMore(result.more);setPage(next)}
    catch(e){setMessage(e instanceof Error?e.message:'Read failed')}
    finally{setBusy(false)}
  }
  return <details className="subpanel-details"><summary>Import from GitHub</summary>
    <form className="editor-form details-grid" onSubmit={e=>void list(e,1)}>
      <div className="form-grid-3">
        <label>GitHub username<input required value={owner} placeholder="organization or user" onChange={e=>{setOwner(e.target.value);setRows([])}}/></label>
        <label>Platform account<select value={account} onChange={e=>{setAccount(e.target.value);setCredential('');setRows([])}}>
          <option value="">Public repositories</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
        {account&&<label>Fine-grained token<select value={credential} onChange={e=>{setCredential(e.target.value);setRows([])}}>
          <option value="">Public access</option>{accounts.find(a=>a.id===account)?.credentials.map(id=><option key={id}>{id}</option>)}</select></label>}
      </div>
      <div className="editor-actions">
        <button disabled={busy}><Search size={13} aria-hidden="true"/> Find repositories</button>
      </div>
    </form>
    {message&&<p role="status" className="status-banner details-grid">{message}</p>}
    {rows.length>0&&<div className="details-grid">
      <ul className="split-list">{rows.map(r=><li key={r.owner+'/'+r.repository}>
        <div className="split-row-top">
          <div className="entity-main">
            <strong>{r.owner}/{r.repository}</strong>
            <span className={`status-chip ${r.visibility==='public'?'tone-ok':'tone-info'}`}>{r.visibility}</span>
          </div>
          <button type="button" className="btn-outline btn-sm" disabled={busy} onClick={async()=>{setBusy(true);try{await post('import',{owner:r.owner,repository:r.repository});setMessage('Imported '+r.repository);onSaved()}
          catch(e){setMessage(e instanceof Error?e.message:'Import failed')}finally{setBusy(false)}}}><Download size={13} aria-hidden="true"/> Import {r.repository}</button>
        </div>
      </li>)}</ul>
      <div className="pagination-row details-grid">
        <button type="button" className="btn-outline btn-sm" disabled={busy||page<=1} onClick={e=>void list(e,page-1)}>Previous GitHub page</button>
        <button type="button" className="btn-outline btn-sm" disabled={busy||!more} onClick={e=>void list(e,page+1)}>Next GitHub page</button>
      </div>
    </div>}
  </details>
}
