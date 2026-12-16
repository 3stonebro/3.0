// The classic dashboard uses selected calendar years, independent of cycle dates.
export function referenceLows(points, value) {
  const latest=points.at(-1).date
  const current=Number(latest.slice(0,4))
  return [...new Set([2011,2015,2018,2022,current])]
    .filter(year=>year>=Number(points[0].date.slice(0,4)) && year<=current)
    .map(year=>{
      const start=year+'-01-01'
      const end=year===current?latest:year+'-12-31'
      const days=points.filter(p=>p.date>=start&&p.date<=end&&Number.isFinite(value(p)))
      const complete=days.length===1+(Date.parse(end)-Date.parse(start))/86400000
      const point=complete?days.reduce((a,b)=>value(b)<value(a)?b:a):null
      return {year:String(year),label:year+(year===current?' YTD':''),point}
    })
}

// The weekly API already computes full-year minima and the latest YTD minimum.
export function weeklyLows({lows,latest}) {
  const current=latest.date.slice(0,4)
  return lows.filter(p=>p.gap<0 || p.date.slice(0,4)===current).map(point=>{
    const year=point.date.slice(0,4)
    return {year,label:year===current?year+' YTD':year,point}
  })
}

export function renderLows(lows, weekly, select){
  const root=document.getElementById('year-lows')
  const usd=n=>n.toLocaleString('en-US',{style:'currency',currency:'USD'})
  const headers=['Year','Low date',weekly?'200W MA':'Z-score','BTC price',weekly?'vs. MA':'vs. realized']
  root.innerHTML=`<h2>Yearly lows</h2>
    <p>${weekly?'Years below the MA, plus the current year. Select a row to model its lowest gap.':'Select a year to apply its lowest Z-score to the latest data.'}</p>
    <table><thead><tr>${headers.map(h=>'<th scope="col">'+h+'</th>').join('')}</tr></thead><tbody></tbody></table>`
  const buttons=[]
  for(const {label,point} of lows){
    const row=root.querySelector('tbody').insertRow()
    if(!point){
      row.innerHTML=`<td>${label}</td><td colspan="4">Incomplete</td>`
      continue
    }
    const gap=weekly?point.gap:(point.mvrv-1)*100
    const date=new Date(point.date).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})
    row.innerHTML=`<td><button type="button" aria-pressed="false">${label}</button></td>
      <td>${date}</td><td>${weekly?usd(point.average):point.z.toFixed(2)}</td>
      <td>${usd(point.price)}</td><td>${gap>0?'+':''}${gap.toFixed(2)}%</td>`
    buttons.push([row.querySelector('button'),point.date])
    row.onclick=()=>{
      select(point,label)
      document.querySelector('.answer').scrollIntoView({block:'nearest'})
    }
  }
  return date=>{
    for(const [button,day] of buttons)button.setAttribute('aria-pressed',date===day)
  }
}
