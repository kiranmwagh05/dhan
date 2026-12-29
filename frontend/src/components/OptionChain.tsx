import {useEffect,useMemo,useState} from 'react';
import ATMCharts from './ATMCharts';
type Market='NIFTY'|'SENSEX';
type Option={last_price?:number;volume?:number;oi?:number;previous_oi?:number;implied_volatility?:number;top_bid_price?:number;top_ask_price?:number;greeks?:{delta?:number}};
type Response={data?:{last_price?:number;oc?:Record<string,{ce?:Option;pe?:Option}>};snapshot?:{snapshot_id:number;captured_at:string;strike_count:number}};
const fmt=(v:number|undefined,d=2)=>typeof v==='number'&&Number.isFinite(v)?v.toLocaleString('en-IN',{maximumFractionDigits:d}):'-';
export default function OptionChain(){
 const [market,setMarket]=useState<Market>('NIFTY'),[expiries,setExpiries]=useState<string[]>([]),[expiry,setExpiry]=useState('');
 const [chain,setChain]=useState<Response|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(false),[now,setNow]=useState(Date.now());
 useEffect(()=>{const id=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(id)},[]);
 useEffect(()=>{let active=true;setExpiries([]);setExpiry('');setChain(null);setError('');setLoading(true);
 fetch(`http://localhost:8000/api/expiries/${market}`).then(async r=>{if(!r.ok){const d=await r.json().catch(()=>({}));throw Error(d.detail||`Expiry HTTP ${r.status}`)}return r.json()}).then(d=>{if(active){const list=Array.isArray(d.expiries)?d.expiries:[];setExpiries(list);setExpiry(list[0]||'');if(!list.length)setError('No expiries available')}}).catch(e=>{if(active)setError(String(e))}).finally(()=>{if(active)setLoading(false)});return()=>{active=false};
 },[market]);
 useEffect(()=>{let active=true,busy=false;setChain(null);if(!expiry)return;
 const load=async()=>{if(busy)return;busy=true;setLoading(true);try{const r=await fetch(`http://localhost:8000/api/optionchain/${market}?expiry=${encodeURIComponent(expiry)}`);if(!r.ok){const d=await r.json().catch(()=>({}));throw Error(d.detail||`Option chain HTTP ${r.status}`)}const d:Response=await r.json();if(!d.data?.oc)throw Error('Missing data.oc');if(active){setChain(d);setError('')}}catch(e){if(active)setError(String(e))}finally{busy=false;if(active)setLoading(false)}};
 void load();const id=setInterval(load,60000);return()=>{active=false;clearInterval(id)};
 },[market,expiry]);
 const strikes=useMemo(()=>Object.keys(chain?.data?.oc||{}).map(Number).filter(Number.isFinite).sort((a,b)=>a-b),[chain]);
 const spot=chain?.data?.last_price;const ix=typeof spot==='number'&&strikes.length?strikes.reduce((best,s,i)=>Math.abs(s-spot)<Math.abs(strikes[best]-spot)?i:best,0):-1;
 const atm=ix>=0?strikes[ix]:null;const visible=ix>=0?strikes.slice(Math.max(0,ix-10),ix+11):[];
 const stamp=chain?.snapshot?.captured_at;const stale=stamp?now-Date.parse(stamp)>90000:false;
 const headings=['CE OI','CE ΔOI','CE Vol','CE IV','CE LTP','CE Bid','CE Ask','CE Delta','Strike','PE Delta','PE Bid','PE Ask','PE LTP','PE IV','PE Vol','PE ΔOI','PE OI'];
 return <main><header><div><h1>Dhan Options Analysis Console</h1><p className="muted">NIFTY / SENSEX | Analysis only | 60-second refresh</p></div><strong>{error?'API Error':stale?'Stale snapshot':loading?'Loading':chain?'Snapshot saved':'Waiting'}</strong></header>
 <div className="card controls"><label>Market<select value={market} onChange={e=>setMarket(e.target.value as Market)}><option>NIFTY</option><option>SENSEX</option></select></label><label>Expiry<select value={expiry} onChange={e=>setExpiry(e.target.value)}><option value="">Select expiry</option>{expiries.map(x=><option key={x}>{x}</option>)}</select></label><span>Spot <b>{fmt(spot)}</b></span><span>ATM <b>{fmt(atm??undefined,0)}</b></span><span>Saved ID <b>{chain?.snapshot?.snapshot_id??'-'}</b></span><span>Last capture <b>{stamp?new Date(stamp).toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata'}):'-'}</b></span></div>
 {error&&<div className="error">{error}</div>}
 <section className="card"><h2>Option Chain: ATM ±10 ({visible.length} strikes)</h2><div className="scroll"><table><thead><tr>{headings.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{visible.map(s=>{const row=chain?.data?.oc?.[String(s)]||chain?.data?.oc?.[`${s}`];const ce=row?.ce,pe=row?.pe;const delta=(o?:Option)=>o?.oi!=null&&o.previous_oi!=null?o.oi-o.previous_oi:undefined;const cells=[fmt(ce?.oi,0),fmt(delta(ce),0),fmt(ce?.volume,0),fmt(ce?.implied_volatility),fmt(ce?.last_price),fmt(ce?.top_bid_price),fmt(ce?.top_ask_price),fmt(ce?.greeks?.delta,3),fmt(s,0),fmt(pe?.greeks?.delta,3),fmt(pe?.top_bid_price),fmt(pe?.top_ask_price),fmt(pe?.last_price),fmt(pe?.implied_volatility),fmt(pe?.volume,0),fmt(delta(pe),0),fmt(pe?.oi,0)];return <tr className={s===atm?'atm':''} key={s}>{cells.map((v,i)=><td key={i}>{v}</td>)}</tr>})}</tbody></table></div>{!visible.length&&<p className="muted">Waiting for a valid chain and spot price.</p>}</section>
 {expiry&&atm!==null&&<ATMCharts market={market} expiry={expiry} atm={atm} strikes={strikes}/>}
 <p className="muted">Snapshots are saved only when the dashboard polls successfully. Historical charts are based on local SQLite observations, not exchange-confirmed trade direction. TradingView Lightweight Charts attribution: <a href="https://www.tradingview.com/" target="_blank" rel="noreferrer">TradingView</a>.</p></main>
}
