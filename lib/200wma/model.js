import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const day = 86400000
export function calculate(rows, today = new Date().toISOString().slice(0,10)) {
  const weeks = [], history = [], lows = new Map()
  let previous
  for (const row of rows) {
    const date = row.time.slice(0,10)
    if (date >= today) continue
    const time = Date.parse(date), price = Number(row.PriceUSD)
    if (!Number.isFinite(time) || !Number.isFinite(price) || price <= 0 ||
        (previous !== undefined && time - previous !== day)) {
      throw Error('Invalid or missing daily price near ' + date)
    }
    previous = time
    if (new Date(time).getUTCDay() === 0) {
      weeks.push(price)
      if (weeks.length > 200) weeks.shift()
    }
    if (weeks.length < 200) continue
    const average = weeks.reduce((sum,p)=>sum+p,0)/200
    const gap = 100*(price/average-1)
    const point = { date, price, average, gap }
    history.push(point)
    const year = date.slice(0,4)
    if (!lows.has(year) || gap < lows.get(year).gap) lows.set(year,point)
  }
  if (!history.length) throw Error('Need 200 completed weekly observations')
  const latest = history.at(-1)
  const weekEnd = new Date(previous-new Date(previous).getUTCDay()*day).toISOString().slice(0,10)
  return { weekEnd, latest, lows: [...lows.values()].filter(p=>p.date.slice(0,4)+'-01-01'>=history[0].date), history }
}

export function publish(rows) {
  const result = calculate(rows)
  const dir = new URL('../../output/200wma/', import.meta.url)
  fs.mkdirSync(dir,{recursive:true})
  const json = JSON.stringify(result)
  const csv = 'date_utc,btc_usd,sma_200_week_usd,gap_percent\n'+result.history.map(
    p=>[p.date,p.price,p.average,p.gap].join(',')
  ).join('\n')+'\n'
  for(const [ext,content] of [['csv',csv],['json',json]]) {
    const file = fileURLToPath(new URL('btc-200wma.'+ext,dir))
    const tmp = file+'.'+process.pid+'.tmp'
    fs.writeFileSync(tmp,content)
    fs.renameSync(tmp,file)
  }
  return {json,csv}
}
