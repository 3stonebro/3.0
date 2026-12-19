function preview(id, points, caption) {
  const el=document.getElementById(id)
  const gap=id==='average'
  const values=points.map(p=>p.value)
  const low=Math.min(...values), high=Math.max(...values)
  // Match the full-range MA dashboard's log price ratio scale.
  const scale=v=>gap?Math.log1p(v/100):v
  const ticks=gap?[-40,0,100,400,1600]:[-1,0,3,6,9,12]
  const top=scale(Math.max(high,ticks.at(-1)))
  const bottom=scale(Math.min(low,ticks[0]))
  const x=i=>46+302*i/(points.length-1)
  const y=v=>12+133*(top-scale(v))/(top-bottom)
  const fmt=v=>v.toFixed(2)+(gap?'%':'')
  const tick=v=>Number(v.toFixed(3))+(gap?'%':'')
  const zero=y(0)
  const line=values.map((v,i)=>(i?'L':'M')+x(i).toFixed(2)+' '+y(v).toFixed(2)).join('')
  const i=values.indexOf(low)
  const lx=x(i),ly=y(low)
  const color=gap?(low<0?'#fa9c91':'#75d6a6'):'#efb84a'
  const grid=[]
  for(const v of ticks){
    grid.push(`<path d="M46 ${y(v)}H348" stroke="${v?'#373630':'#aba391'}"/>
      <text x="39" y="${y(v)+4}" text-anchor="end">${tick(v)}</text>`)
  }
  for(let j=0;j<=4;j++){
    const k=Math.round((points.length-1)*j/4)
    const label=points[k].date.slice(0,4)
    grid.push(`<text x="${x(k)}" y="176" text-anchor="middle">${label}</text>`)
  }
  const latest=values.at(-1)
  const heading=gap?fmt(Math.abs(latest))+(latest===0?' at MA':latest<0?' below':' above'):fmt(latest)
  el.innerHTML=`<b style="color:${gap?latest<0?'var(--down)':'var(--up)':'var(--gold-2)'}">${heading}</b><small>${caption}</small>
    <svg viewBox="0 0 370 185" role="img" aria-label="${gap?'Percentage gap from the 200-week MA':'MVRV Z-score'} from ${points[0].date} through ${points.at(-1).date}. Low of ${fmt(low)} on ${points[i].date}.">
      ${grid.join('')}
      <defs><linearGradient id="${id}-line" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="185">
        <stop offset="${zero/185}" stop-color="${gap?'#75d6a6':'#efb84a'}"/>
        <stop offset="${zero/185}" stop-color="${gap?'#fa9c91':'#efb84a'}"/>
      </linearGradient></defs>
      <path d="${line} L348 ${zero} H46 Z" fill="url(#${id}-line)" opacity=".13"/>
      <path d="${line}" stroke="url(#${id}-line)" stroke-width="1.6" stroke-linejoin="round" fill="none"/>
      <circle cx="${lx}" cy="${ly}" r="4" stroke="${color}" stroke-width="2" fill="#141411"/>
      <text x="${lx+(lx>195?-9:9)}" y="${Math.min(159,ly+16)}" text-anchor="${lx>195?'end':'start'}" fill="${color}" stroke="#141411" stroke-width="4" paint-order="stroke">Low ${fmt(low)}</text>
    </svg>`
}

const BAND_COLORS=['#8c3030','#c45c49','#d98962','#e0b15a','#cabb7a','#a8b86a','#6aaa72','#3d9468','#217a58','#145c42']

function sentiment(data){
  const el=document.getElementById('fng')
  const max=Math.max(...data.bands.map(band=>band.days),1)
  const latest=data.latest
  const bars=data.bands.map((band,i)=>{
    const h=140*band.days/max
    const x=18+i*35
    const y=156-h
    const fill=i===latest.band?'#f0c56a':BAND_COLORS[i]
    return `<rect x="${x}" y="${y.toFixed(1)}" width="26" height="${Math.max(h,2).toFixed(1)}" rx="3" fill="${fill}"/>
      <text x="${x+13}" y="172" text-anchor="middle">${band.min}</text>`
  }).join('')
  const tone=latest.value<=25?'var(--down)':latest.value>=75?'var(--up)':'var(--gold-2)'
  el.innerHTML=`<b style="color:${tone}">${latest.value}</b><small>${latest.classification} · Full history</small>
    <svg viewBox="0 0 370 185" role="img" aria-label="Days spent in each Fear and Greed band from ${data.from} through ${data.to}. Latest reading ${latest.value}, ${latest.classification}.">
      ${bars}
    </svg>`
}

async function load(){
  const [m,w]=await Promise.all(['/api/series','/api/200wma'].map(async url=>(await fetch(url)).json()))
  document.getElementById('date').textContent=m.dailyAsOf===w.latest.date?'Daily close · '+m.dailyAsOf+' UTC':'Daily closes · UTC'
  preview('mvrv',m.t.map((date,i)=>({date,value:m.z[i]})),'Z-score · Full history')
  preview('average',w.history.map(p=>({date:p.date,value:p.gap})),w.latest.average.toLocaleString('en-US',{style:'currency',currency:'USD'})+' MA · Full history')
  loadSentiment()
}

let sentimentTries=0
async function loadSentiment(){
  try{
    const response=await fetch('/api/fng')
    if(!response.ok) throw new Error(String(response.status))
    const data=await response.json()
    if(!data.bands) throw new Error('warming')
    sentiment(data)
  }catch{
    if(sentimentTries++<8) setTimeout(loadSentiment,3000)
  }
}
function refresh(){
  load().catch(()=>{document.getElementById('date').textContent='Preview refresh unavailable'})
}
refresh()
setInterval(refresh,600000)
