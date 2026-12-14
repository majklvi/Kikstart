import { Band } from '../src/band'
import { expect,test } from 'vitest'
import { Synth,defaults } from '../src/synth'
import { PAL } from '../src/race'

function render(rate:number,race:boolean,classic:boolean,withFX=false,fx=0) {
  const synth=new Synth(rate)
  synth.set({...defaults,classic,music:1,fx})
  const left=new Float32Array(rate*5),right=left.slice()
  let pos=0,peak=0,energy=0,high=0,side=0
  for(let t=1;pos<left.length;t++) {
    if(race) synth.step({tick:t+97,parity:t&1,engines:withFX?[235,180]:[0,0],
      falls:withFX && t%40<6?[36,30]:[-1,-1],flames:withFX && t%50<8?[0,32]:[0,0],
      contact:withFX && t%20===1?[2,3]:[0,0]})
    else synth.menu()
    const end=Math.min(left.length,Math.floor(t*rate/PAL))
    synth.render(left,right,pos,end)
    pos=end
  }
  for(let i=1;i<left.length;i++) {
    peak=Math.max(peak,Math.abs(left[i]),Math.abs(right[i]))
    energy+=left[i]**2
    high+=(left[i]-left[i-1])**2
    side+=(left[i]-right[i])**2
  }
  return {left,right,peak,energy,edge:high/energy,width:side/energy}
}
for(const rate of [44100,48000]) {
  for(const race of [false,true]) test((race?'race':'menu')+' · transients and stereo at '+rate,()=>{
    const sid=render(rate,race,true),band=render(rate,race,false)
    expect(sid.width).toBe(0)
    expect(band.width).toBeGreaterThan(.025)
    expect(band.edge).toBeGreaterThan(.04)
    expect(band.energy/band.left.length).toBeGreaterThan(.008)
    expect(Math.max(sid.peak,band.peak)).toBeLessThan(1)
  })
  test('music survives simultaneous falls, fire and bikes at '+rate,()=>{
    const dry=render(rate,true,false)
    const muted=render(rate,true,false,true)
    for(const channel of ['left','right'] as const)
      expect(Buffer.from(dry[channel].buffer).equals(Buffer.from(muted[channel].buffer))).toBe(true)
    const loud=render(rate,true,false,true,1)
    expect(loud.peak).toBeLessThan(1)
    expect(loud.energy).toBeGreaterThan(dry.energy)
  })
}

test('return from SID keeps stereo delay, riffs and pitches in phase',()=>{
  const direct=new Synth(48000),switched=new Synth(48000)
  const l=new Float32Array(958),r=l.slice(),a=l.slice(),b=l.slice()
  for(let i=0;i<320;i++) {
    if(i===90 || i===260) switched.set({...defaults,classic:i===90})
    direct.menu()
    switched.menu()
    direct.render(l,r,0,l.length)
    switched.render(a,b,0,a.length)
  }
  expect(direct.position).toBe(switched.position)
  expect(Buffer.from(a.buffer).equals(Buffer.from(l.buffer))).toBe(true)
  expect(Buffer.from(b.buffer).equals(Buffer.from(r.buffer))).toBe(true)
})

for(const race of [true,false]) test('no independent percussion on an empty '+(race?'race':'menu')+' score',()=>{
  const band=new Band(48000)
  // Traverse all sixteen bars, including the former fills and cymbal accents.
  for(let t=1;t<=2048;t++) {
    band.note(t,race,[])
    for(let i=0;i<32;i++) {
      band.sample()
      if(band.left!==0 || band.right!==0) throw Error('Unexpected sound at tick '+t)
    }
  }
})
