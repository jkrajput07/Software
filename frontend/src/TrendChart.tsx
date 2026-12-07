import {Bar,BarChart,CartesianGrid,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts'
export default function TrendChart({values}:{values:Record<string,number>}){
  const months=Object.entries(values).sort(([a],[b])=>a.localeCompare(b)).map(([month,total])=>({month,total}))
  if(!months.length)return <p className="cc-empty">No project creation history yet.</p>
  return <figure className="chart-figure">
    <div className="chart-caption-row">
      <figcaption className="chart-caption">Project creation by month</figcaption>
      <span className="micro-mono">YTD</span>
    </div>
    <ResponsiveContainer width="100%" height={176}>
      <BarChart data={months} accessibilityLayer margin={{top:8,right:8,left:-20,bottom:0}}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false}/>
        <XAxis dataKey="month" tick={{fill:'var(--chart-axis)',fontSize:12,fontFamily:'var(--font-mono)'}} axisLine={{stroke:'var(--chart-grid)'}} tickLine={false}/>
        <YAxis allowDecimals={false} tick={{fill:'var(--chart-axis)',fontSize:12,fontFamily:'var(--font-mono)'}} axisLine={false} tickLine={false}/>
        <Tooltip contentStyle={{background:'var(--surface)',border:'1px solid var(--border)',borderRadius:'6px',color:'var(--text)',fontSize:'12px',fontFamily:'var(--font-mono)'}} cursor={{fill:'var(--primary-soft)',opacity:0.45}}/>
        <Bar dataKey="total" name="Projects" fill="#2563EB" radius={[4,4,0,0]} maxBarSize={28}/>
      </BarChart>
    </ResponsiveContainer>
  </figure>
}
