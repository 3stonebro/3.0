import {renderComparison,renderQuote,scenarioChange} from '/shared/comparison.js'
import {weeklyLows,renderLows} from '/shared/year-lows.js'
let markLow, yearly
const $ = id => document.getElementById(id)
const usd = n => n.toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2})
const percent = n => (n>0?'+':'')+n.toFixed(2)+'%'
const date = iso => new Date(iso).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
const canvas = $('chart')
const ctx = canvas.getContext('2d')
let data, quote, price, selected, target, range='All', view=[], hover=null
const enabled = id => $(id).getAttribute('aria-pressed')==='true'
const distance = gap => gap===0?'0.00% · At MA':Math.abs(gap).toFixed(2)+'% '+(gap>0?'above':'below')
const gapCanvas=$('history-gap')
const extreme = () => yearly.find(row=>row.year===selected)?.point
function choose(y){
  selected=y
  hover=null
  if(extreme()&&!view.some(p=>p.date===extreme().date))setRange('All')
  render();draw()
}
function build(){
  yearly=weeklyLows(data)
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
$('reset-gap').onclick=()=>choose('now')
function custom(value,editing=false){
  selected=null;target=value;hover=null
  render(editing);draw()
}
$('target').oninput=e=>custom(e.target.valueAsNumber,true)
$('gap').oninput=e=>custom(e.target.valueAsNumber)
$('zero').onclick=()=>custom(0)
function setRange(r){
  range=r;hover=null
  const start=new Date(data.latest.date)
  if(r!=='All')start.setUTCFullYear(start.getUTCFullYear()-parseInt(r))
  view=r==='All'?data.history:data.history.filter(p=>Date.parse(p.date)>=+start)
  for(const b of $('ranges').children)b.setAttribute('aria-pressed',b.textContent===r)
  canvas.setAttribute('aria-valuemax',view.length-1)
  draw()
}
$('ranges').onclick=e=>{if(e.target.matches('button'))setRange(e.target.textContent)}
for(const id of ['btc','ma'])$(id).onclick=()=>{
  $(id).setAttribute('aria-pressed',!enabled(id))
  if(!enabled('btc')&&!enabled('ma'))$(id==='btc'?'ma':'btc').setAttribute('aria-pressed',true)
  draw()
}
function annotateLow(c,x,y,text){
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
  c.strokeStyle='#fffaf0';c.lineWidth=4;c.stroke()
  c.strokeStyle='#926007';c.lineWidth=2;c.stroke()
  c.fillStyle='#fff7df'
  c.beginPath();c.roundRect(left,top,width,20,4);c.fill()
  c.fillStyle='#805000';c.fillText(text,left+6,top+10)
  c.restore()
}

function draw(){
  if(!view.length)return
  const w=canvas.clientWidth,h=canvas.clientHeight,dpr=devicePixelRatio
  canvas.width=w*dpr;canvas.height=h*dpr;ctx.scale(dpr,dpr)
  const x=i=>55+(w-72)*i/(view.length-1)
  const values=view.flatMap(p=>[p.price,p.average])
  const min=Math.log10(Math.min(...values))-.04,max=Math.log10(Math.max(...values))+.04
  const y=v=>12+(h-44)*(max-Math.log10(v))/(max-min)
  ctx.font='11px system-ui';ctx.textBaseline='middle';ctx.fillStyle='#655f56'
  ctx.textAlign='right'
  let previous=h
  for(let n=Math.floor(min);n<=max;n++){
    for(const m of [1,1.5,2,3,4,5,6,7,8,9]){
      const tick=m*10**n,v=y(tick)
      if(v<10||v>h-30||previous-v<34)continue
      ctx.fillText('$'+(tick>=1000?tick/1000+'k':tick),48,v)
      ctx.fillStyle='#dedbd3';ctx.fillRect(55,v,w-72,1);ctx.fillStyle='#655f56'
      previous=v
    }
  }
  ctx.textAlign='center'
  const count=Math.max(2,Math.floor((w-72)/80))
  for(let j=0;j<=count;j++){
    const i=Math.round((view.length-1)*j/count)
    const label=new Date(view[i].date).toLocaleDateString('en-US',range==='All'?{year:'numeric',timeZone:'UTC'}:{month:'short',year:'2-digit',timeZone:'UTC'})
    ctx.fillText(label,Math.min(w-26,x(i)),h-12)
  }
  for(const [id,key,color,width] of [['btc','price','#23231f',1.4],['ma','average','#c9840a',2.4]]){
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
  canvas.setAttribute('aria-valuetext',point.date+' BTC '+usd(point.price)+' MA '+usd(point.average)+' gap '+percent(point.gap))
  drawGap(index,point,x,lowIndex)
  $('tip').hidden=hover===null
  if(index<0)return
  const u=x(index)
  ctx.fillStyle='#8d8476';ctx.fillRect(u,10,1,h-40)
  for(const [id,key,color] of [['btc','price','#23231f'],['ma','average','#c9840a']]){
    if(!enabled(id))continue
    ctx.beginPath();ctx.arc(u,y(point[key]),4,0,Math.PI*2);ctx.fillStyle=color;ctx.fill()
  }
  const low=view[lowIndex]
  if(enabled('btc'))annotateLow(ctx,x(lowIndex),y(low.price),low.date.slice(0,4)+' · '+usd(low.price))
  if(hover===null)return
  $('tip').innerHTML='<b>'+date(point.date)+'</b><br>BTC '+usd(point.price)+'<br>MA '+usd(point.average)+'<br>'+distance(point.gap)+' MA'
  $('tip').style.left=Math.max(0,Math.min(w-$('tip').offsetWidth,u>w/2?u-$('tip').offsetWidth-10:u+10))+'px'
}
gapCanvas.onpointermove=gapCanvas.onpointerdown=canvas.onpointermove=canvas.onpointerdown=e=>{
  const fraction=(e.clientX-canvas.getBoundingClientRect().left-55)/(canvas.clientWidth-72)
  hover=Math.round(Math.max(0,Math.min(1,fraction))*(view.length-1));draw()
}
gapCanvas.onpointerleave=canvas.onpointerleave=e=>{if(e.pointerType==='mouse'){hover=null;draw()}}
gapCanvas.onkeydown=canvas.onkeydown=e=>{
  const i=Number(canvas.getAttribute('aria-valuenow'))
  const next={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:view.length-1,Escape:null}[e.key]
  if(next===undefined)return
  e.preventDefault();hover=next===null?null:Math.max(0,Math.min(view.length-1,next));draw()
}
new ResizeObserver(draw).observe(canvas)
async function get(path){
  const res=await fetch(path,{signal:AbortSignal.timeout(18000)})
  if(!res.ok)throw Error(res.status)
  return res.json()
}
async function history(){
  try{
    data=await get('/api/200wma')
    $('boot').hidden=true;$('app').hidden=false
    $('status').textContent=Date.now()-Date.parse(data.latest.date)>=172800000?'Stale history · last close '+date(data.latest.date):''
    build();render()
  }catch(err){
    console.error(err)
    if(data)$('status').textContent='Refresh failed. Showing saved history.'
    else{
      $('boot').innerHTML='History unavailable. <button>Retry</button>'
      $('boot').querySelector('button').onclick=history
    }
  }
}
async function spot(){
  try{quote=await get('/api/live')}catch{quote=null}
  if(data)render()
}
history();spot()
setInterval(history,600000)
setInterval(spot,30000)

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
  $('scale').textContent=wide?'Log price ratio · 0% = price equals MA':'0% = price equals MA'
  const zero=y(0)
  c.font='11px system-ui';c.textBaseline='middle';c.textAlign='right'
  const ticks=[]
  if(wide){
    for(const v of [-75,-50,-35,-25,0,50,100,200,400,800,1600,3200]){
      if(v>=min&&v<=max&&(ticks.length===0||y(ticks.at(-1))-y(v)>16))ticks.push(v)
    }
  }else for(let v=Math.ceil(min/step)*step;v<=max;v+=step)ticks.push(v)
  for(const v of ticks){
    c.fillStyle=v===0?'#70695f':'#dedbd3'
    c.fillRect(55,y(v),w-72,1)
    c.fillStyle='#655f56'
    c.fillText((v>0?'+':'')+v+'%',48,y(v))
  }
  const line=new Path2D()
  values.forEach((v,i)=>line.lineTo(x(i),y(v)))
  const area=new Path2D(line)
  area.lineTo(x(view.length-1),zero);area.lineTo(x(0),zero);area.closePath()
  for(const [top,bottom,color] of [[0,zero,'#087956'],[zero,h,'#c14235']]){
    c.save();c.beginPath();c.rect(0,top,w,bottom-top);c.clip()
    c.fillStyle=color+'26';c.fill(area);c.strokeStyle=color;c.lineWidth=1.5;c.stroke(line)
    c.restore()
  }
  c.textAlign='center'
  const count=Math.max(2,Math.floor((w-72)/80))
  for(let j=0;j<=count;j++){
    const i=Math.round((view.length-1)*j/count)
    const label=new Date(view[i].date).toLocaleDateString('en-US',range==='All'?{year:'numeric',timeZone:'UTC'}:{month:'short',year:'2-digit',timeZone:'UTC'})
    c.fillText(label,Math.min(w-26,x(i)),h-12)
  }
  if(index>=0){
    c.fillStyle='#8d8476';c.fillRect(x(index),10,1,h-38)
    c.fillStyle=point.gap<0?'#c14235':'#087956'
    c.beginPath();c.arc(x(index),y(point.gap),4,0,Math.PI*2);c.fill()
  }
  const low=view[lowIndex]
  annotateLow(c,x(lowIndex),y(low.gap),low.date.slice(0,4)+' · '+percent(low.gap))
  $('readout').textContent=date(point.date)+' · '+distance(point.gap)
  for(const key of ['aria-valuemax','aria-valuenow','aria-valuetext'])gapCanvas.setAttribute(key,canvas.getAttribute(key))
}
