import {series,implied,low} from './model.js'
const $=id=>document.getElementById(id)
const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d')
const money=(x,n=2)=>x.toLocaleString('en-US',{style:'currency',currency:'USD',minimumFractionDigits:n,maximumFractionDigits:n})
const pct=x=>(x>0?'+':'')+x.toFixed(2)+'%'
const fmt=date=>new Date(date).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
const cap=x=>'$'+Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:2}).format(x)
const score=d=>d.z?.toFixed(2)??'—'
const lines=[['m','Market cap','#354258'],['r','Realized cap','#08aec3'],['z','MVRV Z-Score','#f58a0b']]
let data=[],last,range='All',view=[],selected,hover,focusIndex,failed=false
const hidden=new Set()
$('guide').onclick=()=>document.querySelector('dialog').showModal()
function spark(key,color){
  const nums=data.slice(-90).map(d=>d[key]),lo=Math.min(...nums),span=Math.max(...nums)-lo||1
  const path=nums.map((v,i)=> (i?'L':'M')+i+' '+(44-40*(v-lo)/span)).join(' ')
  return `<svg aria-hidden="true" viewBox="0 0 89 50" preserveAspectRatio="none"><defs><linearGradient id="g${key}" x2="0" y2="1"><stop stop-color="${color}" stop-opacity=".21"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs><path d="${path}V50H0Z" fill="url(#g${key})"/><path d="${path}" stroke="${color}" stroke-width="1.7" fill="none"/></svg>`
}
function snapshot(){
  const {p,real,gap,z,date}=last
  $('asof').textContent=fmt(date)+' · UTC'
  $('metrics').innerHTML=[
    ['Bitcoin price',money(p,0),'USD per BTC','p','#f58a0b'],
    ['Realized price',money(real,0),'USD per BTC','real','#08aec3'],
    ['Price vs. realized',pct(gap),gap<0?'Discount':'Premium','gap',gap<0?'#df525c':'#159970'],
    ['MVRV Z-Score',score(last),z<0?'Below realized price':'At or above realized','z','#f58a0b']
  ].map(([title,value,desc,key,color])=>`<div class="metric">${title}<b style="color:${key==='gap'?color:key==='z'?'#df7100' :'#171c26'}">${value}</b><small>${desc}</small>${spark(key,color)}</div>`).join('')
  $('fixed').textContent='Fixed inputs as of '+fmt(date)+' · Hypothetical scenario'
}
function scenario(z,point){
  selected=point
  document.querySelectorAll('#years button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.date===point?.date))
  const p=implied(last,z)
  $('price').textContent=p===null?'Unavailable':money(p)
  $('change').textContent=p===null?'Enter a finite score that gives a nonnegative price.':
    (p>last.p?'+':'')+money(p-last.p)+' ('+pct((p/last.p-1)*100)+') vs. latest BTC price'
  draw()
}
function preset(d){
  $('target').value=score(d)
  scenario(d.z,d===last?null:d)
}
$('target').oninput=e=>scenario(e.target.valueAsNumber)
for(const [id,step] of [['plus',1],['minus',-1]])$(id).onclick=()=>{
  $('target').value=((Number($('target').value)||0)+step*.01).toFixed(2)
  $('target').oninput({target:$('target')});record('custom')
}
$('reset').onclick=()=>preset(last)
const table=(headers,body)=>'<table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table>'
// Aggregate local usage per browser tab session, without sending visitor data.
function record(event){
  try{
    const stats=JSON.parse(localStorage.getItem('bitlensStats')||'{"visits":0,"comparisons":0,"secondScenarios":0}')
    const session=JSON.parse(sessionStorage.getItem('bitlensSession')||'{}')
    if(!session.started){stats.visits++;session.started=true}
    if(event==='low'&&!session.compared){stats.comparisons++;session.compared=true}
    const target=$('target').valueAsNumber
    if(event&&implied(last,target)!==null){
      if(session.first===undefined)session.first=target
      if(target!==session.first&&!session.second){stats.secondScenarios++;session.second=true}
    }
    localStorage.setItem('bitlensStats',JSON.stringify(stats))
    sessionStorage.setItem('bitlensSession',JSON.stringify(session))
  }catch{} // Storage can be disabled
}
$('target').onchange=()=>record('custom')
function years(){
  const year=Number(last.date.slice(0,4))
  $('years').innerHTML=table(['Year','Low date','Z-score','BTC price','vs. realized'],[2011,2015,2018,2022,year].map(y=>{
    const d=low(data,y,y===year?last.date:undefined)
    if(!d)return '<tr><td>'+y+'</td><td colspan="4">Incomplete</td></tr>'
    return `<tr><td><button aria-pressed="false" data-date="${d.date}">${y}${y===year?' YTD':''}</button></td><td>${fmt(d.date).split(',')[0]}</td><td>${score(d)}</td><td>${money(d.p)}</td><td>${pct(d.gap)}</td></tr>`
  }).join(''))
  for(const b of $('years').querySelectorAll('button'))b.closest('tr').onclick=()=>{
    const point=data.find(d=>d.date===b.dataset.date)
    if(!view.includes(point))setRange('All')
    preset(point);record("low")
    if(innerWidth<620)$('calc').scrollIntoView({block:'nearest'})
  }
}
function inspect(d){
  $('day').value=d.date
  $('daily').innerHTML=table(['BTC price','Market cap','Realized cap','Z-score'],`<tr><td>${money(d.p)}</td><td>${cap(d.m)}</td><td>${cap(d.r)}</td><td>${score(d)}</td></tr>`)
}
$('day').onchange=e=>{
  const d=data.find(x=>x.date===e.target.value)
  if(!d){$('daily').textContent='No observation';return}
  if(!view.includes(d))setRange('All')
  hover=d;inspect(d);draw()
}
for(const [key,name,color] of lines){
  const b=document.createElement('button')
  b.innerHTML='<span style="background:'+color+'"></span>'+name
  b.setAttribute('aria-pressed',true)
  b.onclick=()=>{
    if(hidden.has(key))hidden.delete(key)
    else hidden.add(key)
    b.setAttribute('aria-pressed',!hidden.has(key));draw()
  }
  $('legend').append(b)
}
function setRange(r){
  range=r;hover=null
  const start=new Date(last.date)
  if(r!=='All')start.setUTCFullYear(start.getUTCFullYear()-parseInt(r))
  view=r==='All'?data:data.filter(d=>Date.parse(d.date)>=+start)
  focusIndex=view.length-1
  canvas.setAttribute('aria-valuemax',focusIndex)
  for(const b of $('ranges').children)b.setAttribute('aria-pressed',b.textContent===r)
  draw()
}
$('ranges').onclick=e=>{if(e.target.matches('button'))setRange(e.target.textContent)}
function bounds(){
  const w=canvas.clientWidth,h=canvas.clientHeight
  return {w,h,left:48,right:w-26,top:12,bottom:h-31}
}
function draw(){
  if(!view.length)return
  const {w,h,left,right,top,bottom}=bounds(),scale=devicePixelRatio
  canvas.width=w*scale;canvas.height=h*scale;ctx.scale(scale,scale)
  const a=Date.parse(view[0].date),b=Date.parse(last.date)
  const x=d=>left+(Date.parse(d.date)-a)/(b-a)*(right-left)
  const min=Math.floor(Math.log10(Math.min(...view.map(d=>Math.min(d.m,d.r)))))
  const max=Math.ceil(Math.log10(Math.max(...view.map(d=>Math.max(d.m,d.r)))))
  const ceiling=range==='All'?10:Math.max(1,Math.ceil(Math.max(...view.map(d=>d.z))))
  const y=(v,z)=>bottom-(bottom-top)*(z?(v+1)/(ceiling+1):(Math.log10(v)-min)/(max-min))
  const zero=y(0,true)
  ctx.font='11px system-ui';ctx.textBaseline='middle'
  function label(str,u,v,align='center'){
    ctx.fillStyle='#687385';ctx.textAlign=align;ctx.fillText(str,u,v)
  }
  function rule(u,v,endU,endV,color){
    ctx.strokeStyle=color;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(u,v);ctx.lineTo(endU,endV);ctx.stroke()
  }
  ctx.fillStyle='#e6f7ef';ctx.fillRect(left,zero,right-left,bottom-zero)
  for(let j=min;j<=max;j++){
    const v=y(10**j)
    rule(left,v,right,v,'#e7ebef');label(cap(10**j),left-7,v,'right')
  }
  ctx.setLineDash([4,4]);rule(left,zero,right,zero,'#73b69a');ctx.setLineDash([])
  for(let j=0;j<=ceiling;j+=ceiling>6?2:1)label(j,right+8,y(j,true),'left')
  label(-1,right+8,bottom,'left')
  const count=Math.max(2,Math.floor((right-left)/95))
  if(range==='All'){
    const step=Math.ceil((b-a)/31557600000/count)
    for(let year=2011;year<=Number(last.date.slice(0,4));year+=step){
      label(year,x({date:year+'-01-01'}),bottom+19)
    }
  }else for(let j=0;j<=count;j++){
    const t=new Date(a+(b-a)*j/count)
    label(t.toLocaleString('en-US',{month:'short',year:'2-digit',timeZone:'UTC'}),left+(right-left)*j/count,bottom+19)
  }
  ctx.save();ctx.beginPath();ctx.rect(left,top,right-left,bottom-top);ctx.clip()
  for(const [key,,color] of lines){
    if(hidden.has(key))continue
    ctx.beginPath();ctx.lineWidth=key==='z'?1.45:1.8;ctx.lineJoin='round';ctx.strokeStyle=color
    for(const d of view)if(d[key]!=null)ctx.lineTo(x(d),y(d[key],key==='z'))
    ctx.stroke()
  }
  ctx.restore()
  const d=hover||(view.includes(selected)?selected:null)
  $('tip').hidden=!d
  const current=d||last
  canvas.setAttribute('aria-valuenow',view.indexOf(current))
  canvas.setAttribute('aria-valuetext',current.date+' Z-score '+score(current)+' market cap '+cap(current.m)+' realized cap '+cap(current.r))
  if(!d)return
  const u=x(d)
  rule(u,top,u,bottom,'#939aa5')
  for(const [key,,color] of lines){
    if(hidden.has(key)||d[key]==null)continue
    ctx.beginPath();ctx.arc(u,Math.max(top,y(d[key],key==='z')),4,0,Math.PI*2);ctx.fillStyle=color;ctx.fill()
  }
  $('tip').innerHTML='<b>'+fmt(d.date)+'</b><br>BTC '+money(d.p)+'<br>Market cap '+cap(d.m)+'<br>Realized cap '+cap(d.r)+'<br>Z-score '+score(d)
  $('tip').style.left=Math.max(0,u>w/2?u-$('tip').offsetWidth-10:u+10)+'px'
}
function pointer(e){
  const {left,right}=bounds()
  focusIndex=Math.round(Math.max(0,Math.min(1,(e.clientX-canvas.getBoundingClientRect().left-left)/(right-left)))*(view.length-1))
  hover=view[focusIndex];draw()
}
canvas.onpointermove=canvas.onpointerdown=pointer
canvas.onpointerleave=e=>{if(e.pointerType==='mouse'){hover=null;draw()}}
canvas.onblur=()=>{hover=null;draw()}
canvas.onkeydown=e=>{
  if(e.key==='Escape'){hover=null;draw();return}
  const next={ArrowLeft:focusIndex-1,ArrowRight:focusIndex+1,Home:0,End:view.length-1}[e.key]
  if(next===undefined)return
  e.preventDefault();focusIndex=Math.min(view.length-1,Math.max(0,next))
  hover=view[focusIndex];inspect(hover);draw()
}
new ResizeObserver(draw).observe(canvas)
async function load(){
  $('refresh').disabled=true
  try{
    const res=await fetch('btc.json',{cache:'no-cache'})
    if(!res.ok)throw Error(res.status)
    const {rows,updated}=await res.json()
    const next=series(rows)
    if(next.length<2||!next.every(d=>d.m>0&&d.r>0&&d.s>0))throw Error('Invalid metrics')
    const changed=last?.date!==next.at(-1).date
    data=next;last=data.at(-1)
    $('content').hidden=false
    $('updated').textContent='Last successful download · '+new Date(updated).toUTCString()
    $('day').min=data[0].date;$('day').max=last.date
    snapshot();years();inspect(last);setRange(range)
    if(selected)preset(data.find(d=>d.date===selected.date)??last)
    else if(!changed && $('target').value!==score(last))scenario($('target').valueAsNumber)
    else preset(last)
    record();failed=false
  }catch(err){console.error(err);failed=true}
  $('notice').textContent=!last?'Data unavailable. Use ↻ to retry.':failed||Date.now()-Date.parse(last.date)>=172800000?'Stale data · Showing the last available snapshot from '+fmt(last.date)+'. Use ↻ to retry.':''
  $('refresh').disabled=false
}
$('refresh').onclick=load
load()
setInterval(load,3600000)
