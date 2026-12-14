import { test,expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { courses,Action } from '../src/race'
import { Tournament, recordsAfter, drawFive } from '../src/tournament'

const data=(name:string)=>readFileSync(new URL('../../analysis/vice/'+name,import.meta.url))
test('A–F–H–F–X · every step of both riders against PAL',()=>{
  const series=new Tournament([0,5,7,5,23].map(i=>courses[i]),1)
  const trace=data('series.bin')
  let pos=0
  for(const row of data('series.csv').toString().trim().split(/\r?\n/).slice(1)) {
    const [,letter,start,f1,f2,stop,t1,t2,sum1,sum2]=row.split(',')
    const race=series.start()
    expect(race.course.letter).toBe(letter)
    while(race.countdown) race.step(Action.gas)
    const finishes=[0,0]
    for(let n=+start;n<=+stop;n++) {
      race.step(Action.gas)
      for(let j=0x40;j<=0x55;j++) {
        if(trace[pos++]!==race.memory[j]) throw Error(letter+' '+n+' $'+j.toString(16))
      }
      for(const i of [0,1]) if(!race.memory[0x42+i] && !finishes[i]) finishes[i]=n
    }
    expect(finishes).toEqual([+f1,+f2])
    expect(race.stopped).toBe(true)
    for(let i=0;i<64;i++) race.step()
    series.finish(race)
    expect([race.time(0),race.time(1),race.panel(0).total,race.panel(1).total])
      .toEqual([t1,t2,sum1,sum2].map(t=>Number(t.replace('.',''))))
    expect([series.total(0),series.total(1)]).toEqual([race.panel(0).total,race.panel(1).total])
  }
  expect(pos).toBe(trace.length)
  expect(series.complete).toBe(true)
})

for(const index of [0,5]) test('99.99 limit on '+courses[index].letter,()=>{
  const race=new Tournament(Array(5).fill(courses[index]),1).start()
  const trace=data('limit-'+courses[index].letter.toLowerCase()+'.bin')
  while(race.countdown) race.step(Action.gas)
  let pos=0
  for(let n=1474;pos<trace.length;n++) {
    race.step(n<1483?Action.gas:Action.brake|(n>=1493 && n<1653?Action.lift:0))
    const m=race.memory
    const values=[...m.subarray(0x40,0x56)]
    for(const offset of [0x7c5e,0x7e66]) for(const i of [0,1,3,4]) values.push(m[offset+i])
    for(const v of values) if(v!==trace[pos++]) throw Error('Mismatch at '+n+' byte '+(pos-1))
  }
  expect(race.stopped).toBe(true)
  expect(race.time(0)).toBe(9999)
  expect(race.panel(0).total).toBe(9998)
})

test('computer excluded, humans may tie, second name wins; draw allows repeats',()=>{
  const names=['JANA','PAVEL']
  const first=recordsAfter({},'A',[5000,3500],names,1)
  expect(first.A).toEqual({name:'JANA',time:5000})
  expect(recordsAfter(first,'A',[4300,4300],names,2).A).toEqual({name:'PAVEL',time:4300})
  expect(drawFive(()=>0.999)).toEqual(Array(5).fill(courses[23]))
})
