import {useState} from 'react';
import OptionChain from './components/OptionChain';
import CVDDashboard from './components/CVDDashboard';
export default function App(){
 const [view,setView]=useState<'cvd'|'chain'>('cvd');
 return <><nav className="controls" style={{padding:'12px 20px',background:'#203654',color:'white'}}><strong>Dhan Analysis Console</strong><button type="button" onClick={()=>setView('cvd')} style={{background:view==='cvd'?'#3477d1':'#405b7d'}}>CVD Workspace</button><button type="button" onClick={()=>setView('chain')} style={{background:view==='chain'?'#3477d1':'#405b7d'}}>Options Chain</button></nav>{view==='cvd'?<main><CVDDashboard/></main>:<OptionChain/>}</>;
}
