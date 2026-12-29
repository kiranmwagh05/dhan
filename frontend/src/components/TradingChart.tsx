import {useEffect,useRef} from 'react';
import {createChart,LineSeries,ColorType,type UTCTimestamp} from 'lightweight-charts';
export type ChartLine={name:string;color:string;data:{time:number;value:number}[]};
export default function TradingChart({title,lines}:{title:string;lines:ChartLine[]}){
 const ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  if(!ref.current)return;
  const chart=createChart(ref.current,{width:ref.current.clientWidth,height:260,layout:{background:{type:ColorType.Solid,color:'#ffffff'},textColor:'#45576e'},timeScale:{timeVisible:true,secondsVisible:false}});
  lines.forEach(line=>{
   const s=chart.addSeries(LineSeries,{color:line.color,lineWidth:2,title:line.name});
   const unique=new Map<number,number>();line.data.forEach(p=>{if(Number.isFinite(p.time)&&Number.isFinite(p.value))unique.set(p.time,p.value)});
   s.setData([...unique].sort((a,b)=>a[0]-b[0]).map(([time,value])=>({time:time as UTCTimestamp,value})));
  });
  chart.timeScale().fitContent();const observer=new ResizeObserver(()=>{if(ref.current)chart.applyOptions({width:ref.current.clientWidth})});observer.observe(ref.current);
  return()=>{observer.disconnect();chart.remove()};
 },[lines]);
 return <div className="card"><h2>{title}</h2><div ref={ref}/></div>;
}
