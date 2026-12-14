import { expect,test } from 'vitest'
import { readFileSync } from 'node:fs'
import { fresh,pack,parseFile,read64,unpack,write64 } from '../src/sets'
import { Draft,templates } from '../src/draft'
import { courses,Race } from '../src/race'

const bytes=readFileSync(new URL('../../assets/tracks/courses.bin',import.meta.url))
test('binary and web set round trips preserve original bytes',()=>{
  const set=read64(bytes)
  expect(set.tracks).toEqual(courses)
  expect(Buffer.from(write64(unpack(pack(set)))).equals(bytes)).toBe(true)
  expect(Buffer.from(write64(fresh())).equals(bytes)).toBe(true)
})
test('reject corrupt lengths, IDs, header, names, times and checksums',()=>{
  for(const [pos,v] of [[0,0],[6,201],[6179,1],[6148,0],[6160,255],[7140,1]]) {
    const bad=Uint8Array.from(bytes)
    bad[pos]=v
    expect(()=>parseFile(bad)).toThrow()
  }
  expect(()=>parseFile(bytes.subarray(1))).toThrow()
  expect(()=>unpack(pack(fresh()).replace('NICE','NICE!'))).toThrow()
  expect(()=>unpack(pack(fresh()).replace('"version":1','"version":2'))).toThrow()
})
test('all 64 stamps share the simulator profile and respect both ends',()=>{
  expect(templates.length).toBe(64)
  for(const [i,t] of templates.entries()) {
    const d=new Draft()
    d.tool=i
    d.move(3)
    expect(()=>d.edit('stamp')).toThrow()
    d.move(256-t.ids.length)
    d.edit('stamp')
    expect([...new Race(d.track).memory.slice(0xf300-t.ids.length,0xf300)]).toEqual(t.ids)
    d.undo()
    expect(d.track).toEqual(courses[0])
    d.move(255)
    if(t.ids.length>1) expect(()=>d.edit('stamp')).toThrow()
  }
})
test('DOS /E layout with interrupted ramp survives both formats',()=>{
  const d=new Draft()
  d.index=5
  d.blank()
  d.change({weather:'SNOW'})
  d.move(16)
  for(const variant of ['A4','W2','Q3']) {
    d.tool=templates.findIndex(t=>t.key+t.variant===variant)
    d.edit('stamp')
  }
  const ids=d.track.ids.slice()
  d.move(20)
  d.edit('insert')
  d.move(21)
  d.edit('delete')
  ids[20]=0
  expect(d.track.ids).toEqual(ids)
  expect(read64(write64(unpack(pack(d.set)))).tracks[5].ids).toEqual(ids)
  d.undo()
  d.undo()
  expect(d.cursor).toBe(20)
  expect(d.track.ids[20]).not.toBe(0)
})
