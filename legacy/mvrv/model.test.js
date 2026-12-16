import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {implied,series,low} from './model.js'
const data=series(JSON.parse(readFileSync(new URL('../../output/mvrv/btc.json',import.meta.url))).rows)
test('PRD scenario and invalid inputs',()=>{
  const d={r:1e12,sigma:5e11,s:2e7}
  assert.equal(implied(d,-.36),41000)
  for(const z of [-3,NaN,Infinity,null])assert.equal(implied(d,z),null)
})
test('every defined score reproduces price',()=>{
  for(const d of data.slice(1)){
    assert.equal(implied(d,0),d.real)
    assert.ok(Math.abs(implied(d,d.z)-d.p)<.01)
  }
})
test('historical lows, missing days and ties',()=>{
  assert.deepEqual([2011,2015,2018,2022].map(y=>low(data,y).z.toFixed(2)),['-0.69','-0.60','-0.49','-0.36'])
  assert.equal(low(data.filter(d=>d.date!=='2022-04-01'),2022),null)
  assert.equal(low(data.map(d=>({...d,z:0})),2018).date,'2018-01-01')
})
