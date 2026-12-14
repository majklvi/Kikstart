import { readFileSync } from 'node:fs'
import { test, expect } from 'vitest'
import { periods,init,menuTick,startTick,raceTick,effects,motor } from '../src/score'

for(const track of ['menu','start','race'] as const) test(track+' SID writes in PAL order',()=>{
  const reference=readFileSync(new URL('../../assets/audio/'+track+'.csv',import.meta.url),'utf8')
    .trim().split(/\r?\n/).slice(1).map(row=>{
      const [n,address,value]=row.split(',')
      return [+n,parseInt(address,16)-0xd400,parseInt(value,16)]
    })
  const next={menu:menuTick,start:startTick,race:raceTick}[track]
  let index=0
  for(let i=0;i<=periods[track];i++) {
    const writes=i?next(i):init(track)
    for(let j=0;j<writes.length;j+=2) {
      const expected=reference[index++]
      if(!expected || expected[0]!==i || expected[1]!==writes[j] || expected[2]!==writes[j+1])
        throw Error(track+' tick '+i+' write '+index+' expected '+expected+' got '+writes.slice(j,j+2))
    }
    if(i && track!=='start') expect(next(i+periods[track])).toEqual(writes)
  }
  expect(index).toBe(reference.length)
})
test('motor wrapping, zero speed and later effect taking voice 3',()=>{
  expect(motor(250,1)).toEqual([1,4,0,16,4,32,4,33])
  expect(motor(0,1)).toEqual([1,0,0,0,4,32,4,33])
  expect(effects({tick:120,parity:1,engines:[1,2],falls:[42,-1],flames:[0,32],contact:[0,0]}))
    .toEqual([15,42,14,0,19,9,20,0,18,16,18,17,19,9,20,0,15,60,14,0,18,128,18,129])
})
