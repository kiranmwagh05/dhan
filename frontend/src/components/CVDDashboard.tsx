import {useEffect,useState} from 'react';
import CVDChart,{type CVDPoint} from './CVDChart';
type Market='NIFTY'|'SENSEX';
type Side='CE'|'PE';
type Panel={id:number;market:Market;expiry:string;strike:number|null;side:Side};
const BASE='http://localhost:8000';
function Window({panel,update,remove,minutes}:{panel:Panel;update:(patch:Partial<Panel>)=>void;remove:()=>void;minutes:number}){
 const [expiries,setExpiries]=useState<string[]>([]);
 const [strikes,setStrikes]=useState<number[]>([]);
 const [points,setPoints]=useState<CVDPoint[]>([]);
 const [error,setError]=useState('');
 const [lastUpdate,setLastUpdate]=useState('');
 useEffect(()=>{let active=true;setExpiries([]);setStrikes([]);setPoints([]);setError('');
 fetch(`${BASE}/api/expiries/${panel.market}`).then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.detail||`HTTP ${r.status}`);return d}).then(d=>{if(active){const list:string[]=Array.isArray(d.expiries)?d.expiries:[];setExpiries(list);update({expiry:list[0]||'',strike:null})}}).catch(e=>{if(active)setError(String(e))});
 return()=>{active=false};
 // update is parent state setter and intentionally not used as a dependency
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[panel.market]);
 useEffect(()=>{if(!panel.expiry)return;let active=true;setStrikes([]);setPoints([]);
 fetch(`${BASE}/api/optionchain/${panel.market}?expiry=${encodeURIComponent(panel.expiry)}`).then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.detail||`HTTP ${r.status}`);return d}).then(d=>{if(active){const list=Object.keys(d.data?.oc||{}).map(Number).filter(Number.isFinite).sort((a,b)=>a-b);setStrikes(list);const spot=Number(d.data?.last_price);const closest=list.length&&Number.isFinite(spot)?list.reduce((best,s)=>Math.abs(s-spot)<Math.abs(best-spot)?s:best,list[0]):list[0];update({strike:closest??null})}}).catch(e=>{if(active)setError(String(e))});
 return()=>{active=false};
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[panel.market,panel.expiry]);
 useEffect(()=>{if(panel.strike===null||!panel.expiry)return;let active=true,busy=false;setPoints([]);setError('');
 const load=async()=>{if(busy)return;busy=true;try{const url=`${BASE}/api/cvd/${panel.market}?expiry=${encodeURIComponent(panel.expiry)}&strike=${panel.strike}&side=${panel.side}&minutes=${minutes}`;const r=await fetch(url);const d=await r.json();if(!r.ok)throw Error(d.detail||`HTTP ${r.status}`);if(active){setPoints(Array.isArray(d.history)?d.history:[]);setLastUpdate(new Date().toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata'}));setError('')}}catch(e){if(active)setError(String(e))}finally{busy=false}};
 void load();const id=setInterval(load,60000);return()=>{active=false;clearInterval(id)};
 },[panel.market,panel.expiry,panel.strike,panel.side,minutes]);
 const last=points.length ? points[points.length-1] : undefined;
 return <article className="card" style={{margin:0,minWidth:0}}><div className="controls" style={{justifyContent:'space-between'}}><h2>Window {panel.id} · Estimated CVD</h2><button type="button" onClick={remove} aria-label={`Remove window ${panel.id}`}>Remove</button></div>
 <div className="controls" style={{gap:8}}><label>Market<select value={panel.market} onChange={e=>update({market:e.target.value as Market,expiry:'',strike:null})}><option>NIFTY</option><option>SENSEX</option></select></label>
 <label>Expiry<select value={panel.expiry} onChange={e=>update({expiry:e.target.value,strike:null})}><option value="">Select</option>{expiries.map(x=><option key={x}>{x}</option>)}</select></label>
 <label>Strike<select value={panel.strike??''} onChange={e=>update({strike:e.target.value?Number(e.target.value):null})}><option value="">Select</option>{strikes.map(s=><option key={s} value={s}>{s}</option>)}</select></label>
 <label>Type<select value={panel.side} onChange={e=>update({side:e.target.value as Side})}><option>CE</option><option>PE</option></select></label></div>
 {error&&<p className="error">{error}</p>}
 <div className="controls muted" style={{marginTop:12}}><span>CVD: <b>{last?.estimated_cvd?.toLocaleString('en-IN')??'-'}</b></span><span>Delta: <b>{last?.estimated_delta?.toLocaleString('en-IN')??'-'}</b></span><span>Last poll: {lastUpdate||'-'}</span></div>
 {points.length===0&&!error&&<p className="muted">Waiting for at least two valid stored snapshots of this contract.</p>}
 <CVDChart points={points}/></article>;
}
export default function CVDDashboard(){
 const [panels,setPanels]=useState<Panel[]>([{id:1,market:'NIFTY',expiry:'',strike:null,side:'CE'}]);
 const [nextId,setNextId]=useState(2);const [count,setCount]=useState(1);const [minutes,setMinutes]=useState(60);
 // One shared collector for each unique market/expiry while the CVD workspace is open.
 const subscriptions=Array.from(new Set(panels.filter(p=>p.expiry).map(p=>`${p.market}|${p.expiry}`))).sort().join('~');
 useEffect(()=>{
  const pairs=subscriptions?subscriptions.split('~').map(x=>x.split('|')):[];
  let stopped=false;
  const collect=async()=>{for(const [market,expiry] of pairs){if(stopped)return;try{await fetch(`${BASE}/api/optionchain/${market}?expiry=${encodeURIComponent(expiry)}`)}catch{ /* chart shows data fetch errors separately */ }
    await new Promise(resolve=>setTimeout(resolve,1200));}};
  const id=window.setInterval(()=>{void collect()},60000);
  return()=>{stopped=true;clearInterval(id)};
 },[subscriptions]);
 const update=(id:number,patch:Partial<Panel>)=>setPanels(old=>old.map(p=>p.id===id?{...p,...patch}:p));
 const applyCount=()=>setPanels(old=>{const n=Math.max(1,Math.min(8,count));if(n<=old.length)return old.slice(0,n);const added=Array.from({length:n-old.length},(_,i)=>({id:nextId+i,market:'NIFTY' as Market,expiry:'',strike:null,side:'CE' as Side}));setNextId(x=>x+added.length);return [...old,...added]});
 return <section className="card"><h1>Cumulative Volume Delta Workspace</h1><p className="muted">Choose 1 to 8 independent TradingView chart windows. Price-tick signed volume estimate from Dhan snapshots, not actual aggressor-side delta.</p>
 <div className="controls"><label>Number of windows<select value={count} onChange={e=>setCount(Number(e.target.value))}>{Array.from({length:8},(_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}</select></label><button type="button" onClick={applyCount}>Apply windows</button><label>History<select value={minutes} onChange={e=>setMinutes(Number(e.target.value))}>{[15,30,60,120,240].map(m=><option key={m} value={m}>{m} min</option>)}</select></label></div>
 <div className="grid" style={{marginTop:16}}>{panels.map(p=><Window key={p.id} panel={p} update={patch=>update(p.id,patch)} remove={()=>{setPanels(old=>old.length>1?old.filter(x=>x.id!==p.id):old);setCount(old=>Math.max(1,old-1))}} minutes={minutes}/>)}</div>
 <p className="muted">CVD resets at the beginning of the selected history window. Zero price change inherits the last nonzero price direction. Volume resets are skipped. Data refreshes every 60 seconds while the workspace is open.</p></section>;
}
