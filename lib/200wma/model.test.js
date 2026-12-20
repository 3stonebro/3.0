import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {calculate} from './model.js'

const rows=JSON.parse(fs.readFileSync(new URL('../../data/history.json',import.meta.url)))
test('200 Sunday prices, no incomplete week or look-ahead',()=>{
  const sample=Array.from({length:1402},(_,i)=>({
    time:new Date(Date.UTC(2010,6,18+i)).toISOString(), PriceUSD:i%7===0?i/7+1:500
  }))
  const result=calculate(sample,sample.at(-1).time.slice(0,10))
  assert.equal(result.history.length,8)
  assert.equal(result.history[0].average,100.5)
  assert.equal(result.history[6].average,100.5)
  assert.equal(result.latest.average,101.5)
  assert.equal(result.latest.price,201)
  assert.throws(()=>calculate(sample.slice(0,1393)),/200 completed/)
  assert.throws(()=>calculate(sample.toSpliced(14,1)),/missing/)
})
test('exports agree with independent Sunday sample and daily minima',()=>{
  const {history,latest,lows}=calculate(rows)
  const closes=rows.filter(r=>r.time.slice(0,10)<=latest.date&&new Date(r.time).getUTCDay()===0)
  const expected=closes.slice(-200).reduce((s,r)=>s+Number(r.PriceUSD),0)/200
  assert.equal(latest.average,expected)
  assert.equal(history[0].date,'2014-05-11')
  for(const low of lows){
    const values=history.filter(d=>d.date.slice(0,4)===low.date.slice(0,4))
    assert.equal(low.gap,Math.min(...values.map(d=>d.gap)))
    assert.ok(Math.abs(low.average*(1+low.gap/100)-low.price)<1e-7)
  }
})

import { weeklyLows } from '../../public/shared/year-lows.js'
import { zMeanSd, zOf, zScores } from '../../public/shared/zscore.js'
test('gap z-score uses the population mean and deviation of completed daily gaps', () => {
  const { history, latest } = calculate(rows)
  const gaps = history.map((point) => point.gap)
  const { mean, sd } = zMeanSd(gaps)
  const scores = zScores(gaps)
  assert.equal(scores.at(-1), zOf(latest.gap, mean, sd))
  assert.equal(scores.filter((score) => score == null).length, 0)
  const low = history.reduce((best, point) => point.gap < best.gap ? point : best)
  assert.equal(history[scores.indexOf(Math.min(...scores))].date, low.date)
})
test('weekly table includes negative years and always keeps YTD',()=>{
  const data=calculate(rows)
  const table=weeklyLows(data)
  assert.equal(table.find(r=>r.year==='2020').point.date,'2020-03-12')
  assert.equal(table.some(r=>r.year==='2018'),false)
  const lows=[{date:'2027-01-02',gap:0},{date:'2028-04-01',gap:-0.001},{date:'2029-01-01',gap:5}]
  assert.deepEqual(weeklyLows({lows,latest:lows.at(-1)}).map(r=>r.label),['2028','2029 YTD'])
})
