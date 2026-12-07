import {useEffect,useState} from 'react'
import {QueryClient,QueryClientProvider,useQuery} from '@tanstack/react-query'
import {getCoreRowModel,getSortedRowModel,useReactTable,flexRender,type SortingState} from '@tanstack/react-table'
import {useForm} from 'react-hook-form'
import {zodResolver} from '@hookform/resolvers/zod'
import {z} from 'zod'
import {Search as SearchIcon} from 'lucide-react'
import {Button} from './components/ui/button'

const schema=z.object({query:z.string().trim().min(1,'Enter a search term').max(200)})
type Hit={id:string;name:string;kind:string}
const columns=[{accessorKey:'name',header:'Title'},{accessorKey:'kind',header:'Type'}]

function Search(){
  const [term,setTerm]=useState('')
  const [page,setPage]=useState(0)
  const [sorting,setSorting]=useState<SortingState>([])
  const form=useForm<z.infer<typeof schema>>({resolver:zodResolver(schema)})
  const results=useQuery<Hit[]>({queryKey:['search',term,page],enabled:!!term,queryFn:async({signal})=>{
    const response=await fetch('/api/v1/search?'+new URLSearchParams({q:term,offset:String(page*50)}),{signal,cache:'no-store'})
    if(!response.ok)throw Error('Search unavailable')
    return response.json()
  }})
  const table=useReactTable({data:results.data??[],columns,state:{sorting},onSortingChange:setSorting,
    getCoreRowModel:getCoreRowModel(),getSortedRowModel:getSortedRowModel()})
  return <div className="search-widget">
    <header className="search-header-bar">
      <h2 className="micro-title" style={{margin:0}}>GLOBAL WORKSPACE SEARCH</h2>
      <form className="search-inline-form" onSubmit={form.handleSubmit(({query})=>{setTerm(query);setPage(0)})}>
        <label className="search-input-wrap">
          <span className="sr-only">Search workspace</span>
          <SearchIcon size={16} strokeWidth={1.75} aria-hidden="true"/>
          <input type="search" {...form.register('query')} placeholder="Search across projects, assets, tasks, documents, and files..." maxLength={200}/>
        </label>
        <Button className="search-submit-btn">Search</Button>
      </form>
    </header>
    {form.formState.errors.query&&<p role="alert">{form.formState.errors.query.message}</p>}
    {term&&results.isFetching&&<p role="status" className="cc-empty">Searching…</p>}
    {results.error&&<p role="alert">{results.error.message}</p>}
    {results.data&&(results.data.length?<div className="table-wrap"><table><caption className="sr-only">Search results · page {page+1}</caption>
    <thead>{table.getHeaderGroups().map(g=><tr key={g.id}>{g.headers.map(h=><th key={h.id} scope="col" aria-sort={h.column.getIsSorted()==='asc'?'ascending':h.column.getIsSorted()==='desc'?'descending':'none'}>
      <button type="button" onClick={h.column.getToggleSortingHandler()}>{flexRender(h.column.columnDef.header,h.getContext())}</button></th>)}</tr>)}</thead>
    <tbody>{table.getRowModel().rows.map(r=><tr key={r.original.id}>{r.getVisibleCells().map((c,idx)=><td key={c.id} className={idx===0?'search-name-cell':''}>{idx===1 ? <span className="cat-chip">{String(c.getValue())}</span> : String(c.getValue())}</td>)}</tr>)}</tbody></table></div>:<p className="cc-empty">No matches on this page.</p>)}
    {term&&<div className="search-footer-row">
      <span className="micro-mono">Page {page+1}</span>
      <div className="pagination-row">
        <Button variant="secondary" disabled={!page} onClick={()=>setPage(p=>p-1)}>Previous results</Button>
        <Button variant="secondary" disabled={results.data?.length!==50} onClick={()=>setPage(p=>p+1)}>Next results</Button>
      </div>
    </div>}
  </div>
}
export default function WorkspaceSearch(){
  const [client]=useState(()=>new QueryClient({defaultOptions:{queries:{retry:false,gcTime:0,refetchOnWindowFocus:false}}}))
  useEffect(()=>()=>client.clear(),[client])
  return <QueryClientProvider client={client}><Search/></QueryClientProvider>
}
