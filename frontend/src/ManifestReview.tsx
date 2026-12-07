import {FormEvent,useState} from 'react'

export default function ManifestReview({id,revision,csrf,onSaved}:{id:string;revision:number;csrf:string;onSaved:()=>void}){
  const [source,setSource]=useState<{filename:string;relative_path:string;content:string}|null>(null)
  const [items,setItems]=useState<{name:string;version:string|null;kind:string}[]>([])
  const [error,setError]=useState('')
  async function post(path:string,body:unknown){
    const reply=await fetch('/api/v1/repositories/'+id+'/'+path,{method:'POST',headers:{'X-CSRF-Token':csrf,'Content-Type':'application/json'},body:JSON.stringify(body)})
    const result=await reply.json()
    if(!reply.ok)throw Error(result.detail)
    return result
  }
  async function preview(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setSource(null);setError('')
    const data=new FormData(e.currentTarget)
    const file=data.get('manifest')
    if(!(file instanceof File))return
    try{
      if(file.size>512000)throw Error('Choose a manifest up to 512 KB')
      const input={filename:file.name.endsWith('.csproj')?'project.csproj':file.name,relative_path:String(data.get('path')||file.name),content:await file.text()}
      const result=await post('preview',{filename:input.filename,content:input.content})
      setItems(result.dependencies);setSource(input)
    }catch(e){setError(e instanceof Error?e.message:'Preview failed')}
  }
  return <section className="editor-form">
    <form className="editor-form" onSubmit={preview}>
      <header className="cc-micro-head">
        <h3 className="cc-card-title-sm">Local Manifest Scanner</h3>
        <span className="micro-mono">14 formats</span>
      </header>
      <p className="cc-helper">Scan repository manifest &amp; lockfiles (package.json, pyproject.toml, Cargo.toml, etc.).</p>
      <div className="form-grid-2">
        <label>Manifest or lockfile<input required type="file" name="manifest"/></label>
        <label>Repository-relative path<input name="path" placeholder="Defaults to the selected filename"/></label>
      </div>
      <button className="btn-outline btn-sm">Preview dependencies</button>
    </form>
    {source&&<>
      <p className="micro-muted">{items.length} dependencies found in {source.filename}.</p>
      <div className="table-wrap"><table>
        <thead><tr><th>Package</th><th>Version</th><th>Status</th></tr></thead>
        <tbody>{items.slice(0,50).map((item,i)=><tr key={i}>
          <td><strong>{item.name}</strong></td>
          <td className="mono-output">{item.version||'—'}</td>
          <td><span className={`status-chip ${item.kind==='resolved'?'tone-ok':'tone-info'}`}>{item.kind}</span></td>
        </tr>)}</tbody>
      </table></div>
      {items.length>50&&<p className="cc-empty">Showing first 50 entries.</p>}
      <div className="editor-actions">
        <button type="button" onClick={async()=>{try{await post('dependencies',{...source,expected_revision:revision});setSource(null);onSaved()}catch(e){setError(e instanceof Error?e.message:'Save failed')}}}>Save reviewed inventory</button>
      </div>
    </>}
    {error&&<p role="alert">{error}</p>}
  </section>
}
