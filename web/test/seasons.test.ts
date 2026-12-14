import { test, expect } from 'vitest'
import { landscape } from '../src/landscape'
import { Race, courses, Action, columns } from '../src/race'
import { animation } from '../src/animation'
import art from '../src/generated/art.json'

test('E · wood requires slow riding and tyres require speed',()=>{
  for(const [x,speed,state] of [[58,95,7],[58,96,5],[199,95,7],[199,96,5],[139,127,5],[139,128,7]]) {
    const race=new Race(courses[4])
    const m=race.memory
    expect(art.family[race.course.ids[x]]).toBe(x===139?'T':x===58?'K':'L')
    m[0x68]=m[0xf000+x]
    m[0x42]=7
    m[0x4a]=speed
    race.logic.run(0x9a3b,[0x9a4f,0x9c88])
    expect(m[0x42]).toBe(state)
  }
})

test('F · braking distance on level snow compared to day',()=>{
  for(const [i,ticks] of [[0,23],[5,52]]) {
    const race=new Race({...courses[i],ids:Array(256).fill(0)},2)
    while(race.countdown) race.step()
    race.step(Action.brake)
    race.memory[0x4a]=250
    for(let n=0;n<ticks;n++) {
      expect(race.rider(0).speed).toBeGreaterThanOrEqual(96)
      race.step(Action.brake)
    }
    expect(race.rider(0).speed).toBeLessThan(96)
  }
})

test('PAL obstacle animation matches all 192 charset operations',()=>{
  const page=Uint8Array.from(art.terrain)
  for(let n=1;n<=384;n++) {
    const frame=art.frames[art.order[n%192]-1]
    if(frame) page.set(frame.bytes,frame.offset)
    const {compression,flame,water}=animation(n)
    expect(compression).toBe(page.slice(2008,2016).findIndex(Boolean))
    expect(art.frames[8+water].bytes).toEqual([...page.slice(1984,2000)])
    let rows=0
    for(let i=0;i<64;i++) if(page[1920+i]) rows=Math.max(rows,32-8*(i>>4)-(i%8))
    expect(flame).toBe(rows)
  }
  expect(animation(211).flame).toBe(17)
  expect(animation(224).flame).toBe(32)
})

test('soil leaves every depression open across all 24 courses',()=>{
  for(const course of courses) {
    const svg=landscape(course)
    const soil=svg.match(/<path d="([^"]+)" fill="url\(#(?:soil|ice-shale|dark-soil)\)"/)![1]
    const spans=Array.from(soil.matchAll(/M(-?\d+) 300H(\d+)/g),m=>[Number(m[1]),Number(m[2])])
    const mismatches=course.ids.flatMap((id,i)=>{
      const x=40*i+20
      const covered=spans.some(([left,right])=>left<x && x<right)
      const belowGround=columns[id].heights.some(h=>h<8)
      return covered===belowGround?[i]:[]
    })
    expect(mismatches,course.letter).toEqual([])
  }
})
