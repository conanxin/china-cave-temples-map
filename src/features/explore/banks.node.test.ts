import {test} from 'node:test'
import assert from 'node:assert/strict'
import {records,bankFile,plotAxes,entries,cuts,bright13} from './banks.ts'
import {bedFrame,bedLength,point} from './cliff.ts'
import {distance,worldAt} from './valley.ts'
import {eyeLevel} from './cliffModel.ts'
test('the intermediate image uses a local shift with no bridge control',()=>{
 assert.deepEqual(records.offset,[1.5,-1.5])
 assert.equal(records.ties.length,3)
 assert.ok(records.ties.every(p=>p[1]<630))
 assert.deepEqual(bright13[0],[1087,654])
 assert.equal(Math.max(...records.sensitivity),2.979)
})
test('all nine windows per year are available and the 2013 axis depends on selection',()=>{
 const ranges=records.years.map(y=>{
  assert.equal(y.readings.length,9)
  const a=y.readings.map(r=>r.angle)
  return Math.max(...a)-Math.min(...a)
 })
 assert.ok(ranges[0]<10 && ranges[1]>70 && ranges[2]<10)
 for(let i=0;i<9;i++) {
  const {axes,box}=plotAxes(i)
  assert.equal(box[1][0]-box[0][0],records.years[0].readings[i].width)
  for(const pair of axes)assert.ok(distance(pair[0],pair[1])>5.4)
 }
})
test('twelve fixed 2011 footprints keep signed brightness and shift ranges across all dates',()=>{
 assert.equal(entries.length,12)
 for(const r of entries){
  assert.equal(r.values.length,3)
  assert.ok(r.values.every(v=>v.id===r.id&&v.low<=v.delta&&v.delta<=v.high))
 }
 const old=entries.find(e=>e.id==='R087')!.values[0]
 assert.ok(old.low<0&&old.delta>100)
})
test('mapped sections stay in metres, and exports distinguish image lines and footprints',()=>{
 assert.equal(cuts.length,4)
 assert.equal(cuts[0].points[1][0],1084.5)
 assert.ok(cuts.every(c=>c.distances.every(n=>n>0&&n<16)))
 const geo=bankFile()
 assert.equal(geo.features.length,23)
 assert.equal(geo.features.filter(f=>f.geometry.type==='Polygon').length,12)
 assert.equal(new Set(geo.features.map(f=>f.properties.id)).size,23)
 assert.equal(JSON.stringify(geo).includes('null'),false)
})
test('canal and deck use distinct continuous heights where the routes cross',()=>{
 assert.equal(bedLength,14)
 for(const late of [false,true]){
  const p=worldAt(point(5.04)), level=eyeLevel(p.x,p.z,late)
  assert.ok(level-eyeLevel(p.x,p.z,late,true)>2.5)
  let h=level-2.6
  for(let i=0;i<=140;i++){
   const {p,tilt}=bedFrame(i/10)
   const {x,z}=worldAt(p)
   assert.ok(tilt<0)
   const next=eyeLevel(x,z,late,true)
   assert.ok(Math.abs(h-next)<.005)
   h=next
  }
 }
})
