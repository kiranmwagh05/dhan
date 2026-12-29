import {useEffect,useMemo,useState} from 'react';
import TradingChart,{type ChartLine} from './TradingChart';
export type HistoryRow={snapshot_id:number;captured_at:string;strike:number;option_type:'CE'|'PE';ltp:number|null;oi:number|null;volume:number|null};
const colors=['#2563eb','#16a34a','#dc2626','#9333ea','#ea580c','#0891b2','#be185d','#65a30d','#4f46e5','#ca8a04','#0f766e'];
export default function ATMCharts({market,expiry,atm,strikes}:{market:string;expiry:string;atm:number|null;strikes:number[]}){
 const [rows,setRows]=useState<HistoryRow[]>([]);const [minutes,setMinutes]=useState(60);const [error,setError]=useState('');
 const chosen=useMemo(()=>{const ix=atm===null?-1:strikes.indexOf(atm);return ix<0?[]:strikes.slice(Math.max(0,ix-5),ix+6)},[strikes,atm]);
 useEffect(()=>{let active=true;let busy=false;setRows([]);setError('');
 const load=async()=>{if(!expiry||busy)return;busy=true;try{const r=await fetch(`http://localhost:8000/api/strike-history/${market}?expiry=${encodeURIComponent(expiry)}&minutes=${minutes}`);if(!r.ok)throw Error(`HTTP ${r.status}`);const d=await r.json();if(active){setRows(Array.isArray(d.history)?d.history:[]);setError('')}}catch(e){if(active)setError(String(e))}finally{busy=false}};
 void load();const id=window.setInterval(load,60000);return()=>{active=false;clearInterval(id)};
 },[market,expiry,minutes]);
 const charts=useMemo(()=>{
  const lines=(side:'CE'|'PE',field:'ltp'|'oi'):ChartLine[]=>chosen.map((strike,i)=>({name:`${strike} ${side}`,color:colors[i],data:rows.filter(r=>r.strike===strike&&r.option_type===side&&r[field]!=null).map(r=>({time:Math.floor(Date.parse(r.captured_at)/1000),value:Number(r[field])}))}));
  // Compare only complete snapshots with both CE and PE for all selected strikes.
  const bySnap=new Map<number,{time:number;contracts:Map<string,number>}>();
  rows.forEach(r=>{if(!chosen.includes(r.strike)||r.oi===null)return;const item=bySnap.get(r.snapshot_id)||{time:Math.floor(Date.parse(r.captured_at)/1000),contracts:new Map<string,number>()};item.contracts.set(`${r.strike}-${r.option_type}`,r.oi);bySnap.set(r.snapshot_id,item)});
  const complete=[...bySnap.values()].filter(x=>chosen.length>0&&chosen.every(s=>x.contracts.has(`${s}-CE`)&&x.contracts.has(`${s}-PE`))).sort((a,b)=>a.time-b.time);
  const totals=complete.map(x=>({time:x.time,ce:chosen.reduce((n,s)=>n+x.contracts.get(`${s}-CE`)!,0),pe:chosen.reduce((n,s)=>n+x.contracts.get(`${s}-PE`)!,0)}));
  const changes:ChartLine[]=[{name:'CE OI change',color:'#dc2626',data:[]},{name:'PE OI change',color:'#16a34a',data:[]}];
  for(let i=1;i<totals.length;i++){changes[0].data.push({time:totals[i].time,value:totals[i].ce-totals[i-1].ce});changes[1].data.push({time:totals[i].time,value:totals[i].pe-totals[i-1].pe})}
  const pcr:ChartLine={name:'PCR',color:'#2563eb',data:totals.filter(t=>t.ce>0).map(t=>({time:t.time,value:t.pe/t.ce}))};
  return [lines('CE','ltp'),lines('PE','ltp'),lines('CE','oi'),lines('PE','oi'),changes,[pcr]];
 },[rows,chosen]);
 return <section className="card"><div className="controls"><h2>TradingView ATM ±5 History</h2><label>Period<select value={minutes} onChange={e=>setMinutes(Number(e.target.value))}>{[5,15,30,60].map(m=><option key={m} value={m}>{m} min</option>)}</select></label><span className="muted">ATM {atm??'-'} | {chosen.length} strikes</span></div>{error&&<p className="error">History: {error}</p>}{!rows.length&&!error&&<p className="muted">No stored observations in this period. Leave dashboard open to collect snapshots.</p>}<div className="grid">{['CE Premium','PE Premium','CE OI','PE OI','CE vs PE OI Change','PCR'].map((title,i)=><TradingChart key={title} title={title} lines={charts[i]}/>)}</div><p className="muted">OI changes compare consecutive complete matched-strike snapshots; snapshots may be more than one minute apart. No buyer/seller identity is inferred.</p></section>
}
