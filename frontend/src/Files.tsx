import { Download, Lock, ShieldPlus, UploadCloud } from 'lucide-react'
import {FormEvent,useEffect,useState} from 'react'

interface Attachment {id:string;filename:string;byte_count:number;encrypted:boolean}

function formatBytes(n:number){
  if(n < 1024) return `${n} B`
  if(n < 1024*1024) return `${(n/1024).toFixed(1)} KB`
  return `${(n/(1024*1024)).toFixed(1)} MB`
}

export default function Files({csrf}:{csrf:string}){
  const [files,setFiles]=useState<Attachment[]>([])
  const [projects,setProjects]=useState<{id:string;name:string;code?:string}[]>([])
  const [page,setPage]=useState(0)
  const [refresh,setRefresh]=useState(0)
  const [message,setMessage]=useState('')
  useEffect(()=>{
    const abort=new AbortController()
    async function load(){
      const fetchRows=async(path:string)=>{const r=await fetch(path,{signal:abort.signal});if(!r.ok)throw Error('Files unavailable');return r.json()}
      setFiles(await fetchRows('/api/v1/attachments?offset='+page*50))
      const all=[]
      for(let offset=0;;offset+=200){
        const batch=await fetchRows('/api/v1/projects?limit=200&offset='+offset)
        all.push(...batch)
        if(batch.length<200)break
      }
      setProjects(all)
    }
    void load().catch(e=>{if(!abort.signal.aborted)setMessage(e.message)})
    return ()=>abort.abort()
  },[page,refresh])
  async function upload(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    const form=e.currentTarget
    const data=new FormData(form)
    const file=data.get('file')
    if(!(file instanceof File))return
    if(file.size>16*1024*1024){setMessage('Choose a file up to 16 MiB.');return}
    const params=new URLSearchParams({filename:file.name,encrypted:String(data.has('encrypted'))})
    if(data.get('project'))params.set('project_id',String(data.get('project')))
    try{
      const r=await fetch('/api/v1/attachments?'+params,{method:'POST',headers:{'X-CSRF-Token':csrf},body:file})
      if(!r.ok)throw Error((await r.json()).detail)
      form.reset();setRefresh(v=>v+1);setMessage('File saved.')
    }catch(e){setMessage(e instanceof Error?e.message:'Upload failed')}
  }
  async function download(file:Attachment){
    try{
      const r=await fetch('/api/v1/attachments/'+file.id+'/download',{method:'POST',headers:{'X-CSRF-Token':csrf}})
      if(!r.ok)throw Error((await r.json()).detail)
      const url=URL.createObjectURL(await r.blob())
      const link=document.createElement('a');link.href=url;link.download=file.filename;link.click()
      window.setTimeout(()=>URL.revokeObjectURL(url),1000)
    }catch(e){setMessage(e instanceof Error?e.message:'Download failed')}
  }
  const totalBytes = files.reduce((sum,f)=>sum+f.byte_count,0)
  return <article className="module-page module-files">
    <h2 className="sr-only">Protected files</h2>

    {/* Top Card: Upload & Encrypt Attachment */}
    <section className="cc-card">
      <header className="cc-card-head">
        <h2>Upload &amp; encrypt attachment</h2>
        <span className="micro-mono">SHA-256 + AES-256-GCM</span>
      </header>
      <form className="editor-form" onSubmit={upload}>
        <div className="dropzone-box">
          <div className="dropzone-icon-circle">
            <UploadCloud size={20} strokeWidth={1.75} aria-hidden="true"/>
          </div>
          <p className="subpanel-title">Drop a local file here or click to browse</p>
          <p className="cc-helper">Maximum file size: 16 MiB · Stored with SHA-256 integrity verification</p>
          <label style={{maxWidth:'340px',width:'100%'}}><span className="sr-only">File</span><input type="file" name="file" required/></label>
        </div>
        <div className="filter-top-row">
          <div className="filter-left">
            <label className="inline-select">Project:
              <select name="project">
                <option value="">Unassigned</option>
                {projects.map(p=><option key={p.id} value={p.id}>{p.code ? `${p.code} · ${p.name}` : p.name}</option>)}
              </select>
            </label>
            <label className="check-pill"><input name="encrypted" type="checkbox"/>Encrypt with the unlocked vault</label>
          </div>
          <button><ShieldPlus size={16} strokeWidth={1.75} aria-hidden="true"/> Upload file</button>
        </div>
      </form>
      {message&&<p role="status" className="status-banner">{message}</p>}
    </section>

    {/* Bottom Card: Protected Attachments */}
    <section className="cc-card cc-card-elevated">
      <header className="cc-card-head">
        <div className="editor-title-group">
          <h2>Protected attachments</h2>
          <span className="posture-pill-mono">{files.length} {files.length===1?'file':'files'} · {formatBytes(totalBytes)}</span>
        </div>
      </header>
      {files.length ? <div className="table-wrap"><table>
        <thead>
          <tr>
            <th scope="col">FILE NAME</th>
            <th scope="col">SIZE</th>
            <th scope="col">PROTECTION</th>
            <th scope="col" className="text-right">ACTION</th>
          </tr>
        </thead>
        <tbody>{files.map(f=><tr key={f.id}>
          <td className="text-mono-md">{f.filename}</td>
          <td className="text-mono-md" style={{color:'var(--muted)'}}>{formatBytes(f.byte_count)}</td>
          <td>{f.encrypted ? <span className="pill-secure-sm"><Lock size={12} strokeWidth={1.75} aria-hidden="true"/> AES-256-GCM Encrypted</span> : <span className="pill-neutral">Protected Storage</span>}</td>
          <td className="text-right"><button type="button" className="btn-outline btn-sm" onClick={()=>void download(f)}><Download size={14} strokeWidth={1.75} aria-hidden="true"/> Download</button></td>
        </tr>)}</tbody>
      </table></div> : <p className="cc-empty">No files on this page.</p>}
      <footer className="search-footer-row">
        <span className="micro-mono">{files.length ? `Showing ${page*50+1}–${page*50+files.length}` : '0 files'}</span>
        <div className="pagination-row">
          <button type="button" className="btn-outline btn-sm" disabled={!page} onClick={()=>setPage(n=>n-1)}>Previous files</button>
          <button type="button" className="btn-outline btn-sm" disabled={files.length<50} onClick={()=>setPage(n=>n+1)}>Next files</button>
        </div>
      </footer>
    </section>
  </article>
}
