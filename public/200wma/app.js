import {renderComparison,renderQuote,scenarioChange} from '../shared/comparison.js'
import {weeklyLows,renderLows} from '../shared/year-lows.js'
import {zMeanSd,zOf,zScores} from '../shared/zscore.js'
import {ink, signColor} from '../shared/palette.js'
import {applyWheelZoom, bindChartGestures} from '../shared/zoom.js'
let markLow, yearly
const $ = id => document.getElementById(id)
const usd = n => n.toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2})
const percent = n => (n>0?'+':'')+n.toFixed(2)+'%'
const date = iso => new Date(iso).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
let canvas, ctx, gapCanvas
let data, quote, price, selected, target, range='All', view=[], hover=null
let viewFrom=0, viewTo=Infinity
const enabled = id => $(id).getAttribute('aria-pressed')==='true'
const distance = gap => gap===0?'0.00% · At MA':Math.abs(gap).toFixed(2)+'% '+(gap>0?'above':'below')
const fmtZ = z => z==null||Number.isNaN(z)?'—':(z<0?'−':z>0?'+':'')+Math.abs(z).toFixed(2)
const plotLeft=55, plotRight=54
const plotX = (width,i,n) => plotLeft+(width-plotLeft-plotRight)*i/(n-1)
let gapMean=null, gapSd=null
let mountId = 0
let syncScrolls = []
const extreme = () => yearly.find(row=>row.year===selected)?.point
function choose(y){
  selected=y
  hover=null
  if(extreme()&&!view.some(p=>p.date===extreme().date))setRange('All')
  render();draw()
}
function build(){
  yearly=weeklyLows(data)
  const gaps=data.history.map(point=>point.gap)
  const stats=zMeanSd(gaps)
  gapMean=stats.mean
  gapSd=stats.sd
  const scores=zScores(gaps)
  data.history.forEach((point,index)=>{point.gapZ=scores[index]})
  if(selected===undefined)selected=yearly.reduce((a,b)=>a.point.gap<=b.point.gap?a:b).year
  if(selected && selected!=='now' && !extreme()) selected='now'
  markLow=renderLows(yearly,true,point=>choose(point.date.slice(0,4)))
  $('asof').textContent='Through '+date(data.latest.date)
  setRange(range)
}
function render(editing=false){
  const {average,date:day,price:close}=data.latest
  const live=quote?.spotLive && Date.now()-quote.spotAt<90000
  price=live?quote.price:close
  const gap=renderComparison(price,average)
  renderQuote(live?quote:null,close,date(day),date(data.weekEnd))
  $('now').textContent=percent(gap)
  const liveZ=zOf(gap,gapMean,gapSd)
  $('gap-z').textContent=fmtZ(liveZ)
  $('gap-z').style.color=signColor(liveZ)
  markLow(extreme()?.date)
  const point=extreme()
  if(point)target=point.gap
  else if(selected==='now')target=gap
  if(!editing && document.activeElement!==$('target'))$('target').value=Number.isFinite(target)?target.toFixed(2):''
  if(document.activeElement!==$('gap')){
    const limit=Number.isFinite(target)&&target>=-100?Math.max(60,Math.ceil(Math.abs(target))):60
    $('gap').min=-Math.min(limit,100)
    $('gap').max=limit
    $('min').textContent=$('gap').min+'%'
    $('max').textContent='+'+limit+'%'
  }
  $('gap').value=Number.isFinite(target)?target:0
  $('reset-gap').setAttribute('aria-pressed',selected==='now')
  const result=selected==='now'?price:average*(1+target/100)
  const valid=Number.isFinite(result)&&target>=-100
  $('scenario').textContent=point?'At the '+selected+' yearly low':selected==='now'?'Current BTC price':'Implied BTC price'
  $('price').textContent=valid?usd(result):'Unavailable'
  $('change').textContent=valid?scenarioChange(result,price,live):'Enter a percentage of −100 or higher.'
  $('detail').textContent=point?date(point.date)+' · BTC '+usd(point.price)+' · MA '+usd(point.average):'Fixed average · '+usd(average)
}
function custom(value,editing=false){
  selected=null;target=value;hover=null
  render(editing);draw()
}
function showRange(label){
  range=label
  for(const b of $('ranges').children)b.setAttribute('aria-pressed',b.textContent===label)
}
function setView(from,to,label){
  const history=data.history
  const end=Math.min(history.length, Number.isFinite(to)?to:history.length)
  const start=Math.max(0, Math.min(from, Math.max(0, end-2)))
  viewFrom=start
  viewTo=end>=history.length?Infinity:end
  view=history.slice(start, end)
  hover=null
  showRange(label)
  canvas.setAttribute('aria-valuemax',view.length-1)
  draw()
}
function setRange(r){
  if(!data)return
  if(r==='All'){setView(0, Infinity, 'All');return}
  const start=new Date(data.latest.date)
  start.setUTCFullYear(start.getUTCFullYear()-parseInt(r))
  const cutoff=start.toISOString().slice(0,10)
  const from=data.history.findIndex(p=>p.date>=cutoff)
  setView(from<0?0:from, Infinity, r)
}
function onWheel(event){
  if(!data?.history?.length)return
  const count=data.history.length
  const end=Math.min(count, Number.isFinite(viewTo)?viewTo:count)
  const next=applyWheelZoom(event,{
    plotLeft, plotRight, count,
    start:Math.min(viewFrom, Math.max(0, end-2)),
    end,
  })
  if(!next)return
  setView(next.start, next.end, '')
}
function annotateLow(c,x,y,text,color){
  const {clientWidth:w,clientHeight:h}=c.canvas
  c.save()
  c.font='600 12px system-ui'
  c.textAlign='left'
  c.textBaseline='middle'
  const width=c.measureText(text).width+12
  const left=x+12+width<=w-6?x+12:Math.max(4,x-12-width)
  const top=Math.max(3,Math.min(h-48,y+10))
  c.beginPath()
  c.arc(x,y,7,0,2*Math.PI)
  c.strokeStyle=ink.card;c.lineWidth=4;c.stroke()
  c.strokeStyle=color;c.lineWidth=2;c.stroke()
  c.fillStyle='#1c1b18'
  c.beginPath();c.roundRect(left,top,width,20,4);c.fill()
  c.fillStyle=color;c.fillText(text,left+6,top+10)
  c.restore()
}

function draw(){
  if(!view.length || !canvas?.isConnected || !gapCanvas?.isConnected)return
  for(const sync of syncScrolls)sync()
  const w=canvas.clientWidth,h=canvas.clientHeight,dpr=devicePixelRatio
  canvas.width=w*dpr;canvas.height=h*dpr;ctx.scale(dpr,dpr)
  const x=i=>plotX(w,i,view.length)
  const values=view.flatMap(p=>[p.price,p.average])
  const min=Math.log10(Math.min(...values))-.04,max=Math.log10(Math.max(...values))+.04
  const y=v=>12+(h-44)*(max-Math.log10(v))/(max-min)
  ctx.font='11px system-ui';ctx.textBaseline='middle';ctx.fillStyle=ink.label
  ctx.textAlign='right'
  let previous=h
  for(let n=Math.floor(min);n<=max;n++){
    for(const m of [1,1.5,2,3,4,5,6,7,8,9]){
      const tick=m*10**n,v=y(tick)
      if(v<10||v>h-30||previous-v<34)continue
      ctx.fillText('$'+(tick>=1000?tick/1000+'k':tick),48,v)
      ctx.fillStyle=ink.grid;ctx.fillRect(plotLeft,v,w-plotLeft-plotRight,1);ctx.fillStyle=ink.label
      previous=v
    }
  }
  ctx.textAlign='center'
  const count=Math.max(2,Math.floor((w-plotLeft-plotRight)/80))
  const years=(Date.parse(view.at(-1).date)-Date.parse(view[0].date))/31557600000
  for(let j=0;j<=count;j++){
    const i=Math.round((view.length-1)*j/count)
    const label=new Date(view[i].date).toLocaleDateString('en-US',years>6?{year:'numeric',timeZone:'UTC'}:{month:'short',year:'2-digit',timeZone:'UTC'})
    ctx.fillText(label,Math.min(w-plotRight,x(i)),h-12)
  }
  for(const [id,key,color,width] of [['btc','price',ink.price,1.4],['ma','average',ink.series,2.4]]){
    if(!enabled(id))continue
    ctx.beginPath();ctx.lineWidth=width;ctx.strokeStyle=color
    view.forEach((p,i)=>{
      if(i&&key==='average')ctx.lineTo(x(i),y(view[i-1].average))
      ctx.lineTo(x(i),y(p[key]))
    })
    ctx.stroke()
  }
  const marker=extreme()
  let lowIndex=view.findIndex(p=>p.date===marker?.date)
  // A zoomed range can exclude the selected year. Keep the scenario unchanged.
  if(lowIndex<0)lowIndex=view.reduce((best,p,i)=>p.gap<view[best].gap?i:best,0)
  const index=hover??lowIndex
  const point=view[index]??view.at(-1)
  canvas.setAttribute('aria-valuenow',index<0?view.length-1:index)
  canvas.setAttribute('aria-valuetext',point.date+' BTC '+usd(point.price)+' MA '+usd(point.average)+' gap '+percent(point.gap)+' z '+fmtZ(point.gapZ))
  drawGap(index,point,x,lowIndex)
  $('tip').hidden=hover===null
  if(index<0)return
  const u=x(index)
  ctx.fillStyle=ink.zero;ctx.fillRect(u,10,1,h-40)
  for(const [id,key,color] of [['btc','price',ink.price],['ma','average',ink.series]]){
    if(!enabled(id))continue
    ctx.beginPath();ctx.arc(u,y(point[key]),4,0,Math.PI*2);ctx.fillStyle=color;ctx.fill()
  }
  const low=view[lowIndex]
  if(enabled('btc'))annotateLow(ctx,x(lowIndex),y(low.price),low.date.slice(0,4)+' · '+usd(low.price),ink.series)
  if(hover===null)return
  $('tip').innerHTML='<b>'+date(point.date)+'</b><br>BTC '+usd(point.price)+'<br>MA '+usd(point.average)+'<br>'+distance(point.gap)+' MA<br>Gap z-score '+fmtZ(point.gapZ)
  $('tip').style.left=Math.max(0,Math.min(w-$('tip').offsetWidth,u>w/2?u-$('tip').offsetWidth-10:u+10))+'px'
}
async function get(path){
  const res=await fetch(path,{signal:AbortSignal.timeout(18000)})
  if(!res.ok)throw Error(res.status)
  return res.json()
}
async function history(){
  const id=mountId
  try{
    const next=await get('/api/200wma')
    if(id!==mountId || !canvas?.isConnected)return
    data=next
    $('boot').hidden=true;$('app').hidden=false
    $('status').textContent=Date.now()-Date.parse(data.latest.date)>=172800000?'Stale history · last close '+date(data.latest.date):''
    build();render()
  }catch(err){
    if(id!==mountId || !canvas?.isConnected)return
    console.error(err)
    if(data)$('status').textContent='Refresh failed. Showing saved history.'
    else{
      $('boot').innerHTML='History unavailable. <button>Retry</button>'
      $('boot').querySelector('button').onclick=history
    }
  }
}
async function spot(){
  const id=mountId
  try{quote=await get('/api/live')}catch{quote=null}
  if(id!==mountId || !canvas?.isConnected)return
  if(data)render()
}

function drawGap(index,point,x,lowIndex){
  const c=gapCanvas.getContext('2d')
  const w=gapCanvas.clientWidth,h=gapCanvas.clientHeight,dpr=devicePixelRatio
  gapCanvas.width=w*dpr;gapCanvas.height=h*dpr;c.scale(dpr,dpr)
  const values=view.map(p=>p.gap)
  const max=Math.max(10,...values), min=Math.min(-10,...values)
  const step=[5,10,20,25,50,100,200,250,500,1000].find(n=>(max-min)/n<=5)??2000
  // Compress large historical premiums while retaining detail near parity.
  const wide=max>200
  const scale=v=>wide?Math.log1p(v/100):v
  const y=v=>12+(h-42)*(scale(max)-scale(v))/(scale(max)-scale(min))
  $('scale').textContent=(wide?'Log price ratio · ':'')+'0% = price equals MA · right axis is the gap z-score'
  const zero=y(0)
  c.font='11px system-ui';c.textBaseline='middle';c.textAlign='right'
  const ticks=[]
  if(wide){
    for(const v of [-75,-50,-35,-25,0,50,100,200,400,800,1600,3200]){
      if(v>=min&&v<=max&&(ticks.length===0||y(ticks.at(-1))-y(v)>16))ticks.push(v)
    }
  }else for(let v=Math.ceil(min/step)*step;v<=max;v+=step)ticks.push(v)
  for(const v of ticks){
    c.fillStyle=v===0?ink.zero:ink.grid
    c.fillRect(plotLeft,y(v),w-plotLeft-plotRight,1)
    c.fillStyle=ink.label
    c.fillText((v>0?'+':'')+v+'%',48,y(v))
  }
  const line=new Path2D()
  values.forEach((v,i)=>line.lineTo(x(i),y(v)))
  const area=new Path2D(line)
  area.lineTo(x(view.length-1),zero);area.lineTo(x(0),zero);area.closePath()
  for(const [top,bottom,color] of [[0,zero,ink.up],[zero,h,ink.down]]){
    c.save();c.beginPath();c.rect(0,top,w,bottom-top);c.clip()
    c.fillStyle=color+'26';c.fill(area);c.strokeStyle=color;c.lineWidth=1.5;c.stroke(line)
    c.restore()
  }
  if(gapSd){
    c.textAlign='left'
    let previous=h
    const minZ=Math.ceil(((min-gapMean)/gapSd)*2)/2
    const maxZ=Math.floor(((max-gapMean)/gapSd)*2)/2
    for(let z=minZ;z<=maxZ;z+=0.5){
      const yy=y(gapMean+z*gapSd)
      if(yy<10||yy>h-30||previous-yy<16)continue
      c.fillStyle=ink.label
      c.fillText((z>0?'+':z<0?'−':'')+Math.abs(z).toFixed(1).replace(/\.0$/,'')+'σ',w-plotRight+8,yy)
      previous=yy
    }
  }
  c.textAlign='center'
  const count=Math.max(2,Math.floor((w-plotLeft-plotRight)/80))
  for(let j=0;j<=count;j++){
    const i=Math.round((view.length-1)*j/count)
    const label=new Date(view[i].date).toLocaleDateString('en-US',(Date.parse(view.at(-1).date)-Date.parse(view[0].date))/31557600000>6?{year:'numeric',timeZone:'UTC'}:{month:'short',year:'2-digit',timeZone:'UTC'})
    c.fillText(label,Math.min(w-plotRight,x(i)),h-12)
  }
  if(index>=0){
    c.fillStyle=ink.zero;c.fillRect(x(index),10,1,h-38)
    c.fillStyle=signColor(point.gap)
    c.beginPath();c.arc(x(index),y(point.gap),4,0,Math.PI*2);c.fill()
  }
  const low=view[lowIndex]
  annotateLow(c,x(lowIndex),y(low.gap),low.date.slice(0,4)+' · '+percent(low.gap),signColor(low.gap))
  $('readout').textContent=date(point.date)+' · '+distance(point.gap)+' · z '+fmtZ(point.gapZ)
  for(const key of ['aria-valuemax','aria-valuenow','aria-valuetext'])gapCanvas.setAttribute(key,canvas.getAttribute(key))
}

export function mountWma(){
  mountId+=1
  canvas=$('chart')
  ctx=canvas.getContext('2d')
  gapCanvas=$('history-gap')
  data=undefined
  quote=undefined
  price=undefined
  selected=undefined
  target=undefined
  range='All'
  view=[]
  viewFrom=0
  viewTo=Infinity
  hover=null
  gapMean=null
  gapSd=null
  const reset=$('reset-gap')
  const targetInput=$('target')
  const gap=$('gap')
  const zero=$('zero')
  const ranges=$('ranges')
  const btc=$('btc')
  const ma=$('ma')
  reset.onclick=()=>choose('now')
  targetInput.oninput=e=>custom(e.target.valueAsNumber,true)
  gap.oninput=e=>custom(e.target.valueAsNumber)
  zero.onclick=()=>custom(0)
  ranges.onclick=e=>{if(e.target.matches('button'))setRange(e.target.textContent)}
  const toggle=button=>{
    button.onclick=()=>{
      button.setAttribute('aria-pressed',!enabled(button.id))
      if(!enabled('btc')&&!enabled('ma'))(button===btc?ma:btc).setAttribute('aria-pressed',true)
      draw()
    }
  }
  toggle(btc)
  toggle(ma)
  const onPointer=e=>{
    const box=e.currentTarget.getBoundingClientRect()
    const fraction=(e.clientX-box.left-plotLeft)/(e.currentTarget.clientWidth-plotLeft-plotRight)
    hover=Math.round(Math.max(0,Math.min(1,fraction))*(view.length-1));draw()
  }
  const onLeave=e=>{if(e.pointerType==='mouse'){hover=null;draw()}}
  const onKey=e=>{
    const i=Number(canvas.getAttribute('aria-valuenow'))
    const next={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:view.length-1,Escape:null}[e.key]
    if(next===undefined)return
    e.preventDefault();hover=next===null?null:Math.max(0,Math.min(view.length-1,next));draw()
  }
  const gestures=new Map()
  syncScrolls=[]
  for(const el of [canvas,gapCanvas]){
    el.onkeydown=onKey
    el.addEventListener('wheel', onWheel, {passive:false})
    const gesture=bindChartGestures(el, {
      geometry(){return {plotLeft, plotRight}},
      readSpan(){
        if(!data?.history || data.history.length<2)return null
        const count=data.history.length
        const end=Math.min(count, Number.isFinite(viewTo)?viewTo:count)
        return {count, start:Math.min(viewFrom, Math.max(0, end-2)), end}
      },
      writeSpan(next){setView(next.start, next.end, '')},
      reset(){setRange('All')},
      hover:onPointer,
      leave:onLeave,
    })
    gestures.set(el, gesture)
    syncScrolls.push(gesture.sync)
  }
  const observer=new ResizeObserver(draw)
  observer.observe(canvas)
  const historyTimer=setInterval(history,600000)
  const spotTimer=setInterval(spot,30000)
  history()
  spot()
  return ()=>{
    mountId+=1
    clearInterval(historyTimer)
    clearInterval(spotTimer)
    observer.disconnect()
    reset.onclick=null
    targetInput.oninput=null
    gap.oninput=null
    zero.onclick=null
    ranges.onclick=null
    btc.onclick=null
    ma.onclick=null
    syncScrolls=[]
    for(const el of [canvas,gapCanvas]){
      el.onkeydown=null
      el.removeEventListener('wheel', onWheel)
      gestures.get(el)?.()
    }
  }
}
