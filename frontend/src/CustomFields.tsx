import { Plus, X } from 'lucide-react'
interface Field{label:string;kind:string;options:string[];value:string|string[]|number|boolean|null}
const kinds=['text','multiline','number','date','boolean','url','dropdown','multi-select','entity','file']
export default function CustomFields({stored,onChange}:{stored:unknown;onChange:(fields:Field[])=>void}){
  const fields:Field[]=Array.isArray(stored)?stored.filter(f=>f&&typeof f.label==='string'&&kinds.includes(f.kind)):[]
  function change(index:number,patch:Partial<Field>){onChange(fields.map((f,i)=>i===index?{...f,...patch}:f))}
  return <section className="subpanel-plain">
    <div className="subpanel-head">
      <h4 className="subpanel-title">Typed custom fields</h4>
      <button type="button" className="btn-outline btn-sm" onClick={()=>onChange([...fields,{label:'',kind:'text',options:[],value:null}])}><Plus size={14} strokeWidth={1.75} aria-hidden="true"/> Add custom field</button>
    </div>
    {fields.length ? <div className="custom-fields-grid">{fields.map((f,i)=><fieldset key={i} className="cf-card">
      <div className="cf-card-head">
        <span className="cf-legend">{f.label||'New field'}</span>
        <div className="cf-head-right">
          <span className="code-chip">{f.kind}</span>
          <button type="button" className="icon-btn-subtle" aria-label={`Remove field ${i+1}`} onClick={()=>onChange(fields.filter((_,j)=>j!==i))}><X size={13} strokeWidth={1.75} aria-hidden="true"/></button>
        </div>
      </div>
      <div className="form-grid-2">
        <label>Field name<input value={f.label} required maxLength={100} onChange={e=>change(i,{label:e.target.value})}/></label>
        <label>Field type<select value={f.kind} onChange={e=>change(i,{kind:e.target.value,value:null,options:[]})}>{kinds.map(k=><option key={k}>{k}</option>)}</select></label>
      </div>
      {['dropdown','multi-select'].includes(f.kind)&&<label>Choices, one per line<textarea value={f.options.join('\n')} onChange={e=>change(i,{options:e.target.value.split('\n'),value:null})}/></label>}
      {f.kind==='boolean'?<label className="plain-check"><input type="checkbox" checked={f.value===true} onChange={e=>change(i,{value:e.target.checked})}/>Enabled</label>:
      f.kind==='dropdown'?<label>Value<select value={String(f.value??'')} onChange={e=>change(i,{value:e.target.value||null})}><option value="">Unset</option>{f.options.map((o,j)=><option key={j}>{o}</option>)}</select></label>:
      f.kind==='multi-select'?<label>Values<select multiple value={Array.isArray(f.value)?f.value:[]} onChange={e=>change(i,{value:Array.from(e.target.selectedOptions,o=>o.value)})}>{f.options.map((o,j)=><option key={j}>{o}</option>)}</select></label>:
      f.kind==='multiline'?<label>Value<textarea value={String(f.value??'')} onChange={e=>change(i,{value:e.target.value})}/></label>:
      <label>{f.kind==='entity'?'Asset ID':f.kind==='file'?'Attachment ID':'Value'}<input className={['number','date'].includes(f.kind)?'mono-input':undefined} type={['number','date','url'].includes(f.kind)?f.kind:'text'} step={f.kind==='number'?'any':undefined} value={String(f.value??'')} onChange={e=>change(i,{value:e.target.value===''?null:f.kind==='number'?Number(e.target.value):e.target.value})}/></label>}
    </fieldset>)}</div> : <p className="cc-empty">No custom fields defined for this project.</p>}
  </section>
}
