import {useEffect,useRef} from 'react';
import {createChart,HistogramSeries,LineSeries,ColorType,type UTCTimestamp} from 'lightweight-charts';
export type CVDPoint={timestamp:string;snapshot_id:number;price:number;volume_increment:number;estimated_delta:number;estimated_cvd:number};
export default function CVDChart({points}:{points:CVDPoint[]}){
 const root=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  if(!root.current)return;
  const chart=createChart(root.current,{width:Math.max(250,root.current.clientWidth),height:280,
    layout:{background:{type:ColorType.Solid,color:'#fff'},textColor:'#45576e'},
    timeScale:{timeVisible:true,secondsVisible:false},
    grid:{vertLines:{color:'#edf2f7'},horzLines:{color:'#edf2f7'}}});
  const line=chart.addSeries(LineSeries,{color:'#2563eb',lineWidth:2,title:'Est. CVD'});
  const histogram=chart.addSeries(HistogramSeries,{priceScaleId:'left',title:'Est. Delta',priceFormat:{type:'volume'}});
  chart.priceScale('left').applyOptions({visible:false,scaleMargins:{top:0.72,bottom:0}});
  const unique=new Map<number,CVDPoint>();
  points.forEach(p=>{const time=Math.floor(Date.parse(p.timestamp)/1000);if(Number.isFinite(time)&&Number.isFinite(p.estimated_cvd))unique.set(time,p)});
  const entries=[...unique].sort((a,b)=>a[0]-b[0]);
  line.setData(entries.map(([t,p])=>({time:t as UTCTimestamp,value:p.estimated_cvd})));
  histogram.setData(entries.map(([t,p])=>({time:t as UTCTimestamp,value:p.estimated_delta,color:p.estimated_delta>=0?'#16a34a88':'#dc262688'})));
  chart.timeScale().fitContent();
  const observer=new ResizeObserver(()=>{if(root.current)chart.applyOptions({width:Math.max(250,root.current.clientWidth)})});
  observer.observe(root.current);return()=>{observer.disconnect();chart.remove()};
 },[points]);
 return <div ref={root} style={{width:'100%',minWidth:0}}/>;
}
