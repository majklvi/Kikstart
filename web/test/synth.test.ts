import { readFileSync } from 'node:fs'
import { expect,test } from 'vitest'
import { Synth,defaults } from '../src/synth'
import type { Ride } from '../src/score'

function frame(tick:number):Ride {
  return {tick,parity:tick&1,engines:[0,0],falls:[-1,-1],flames:[0,0],contact:[0,0]}
}
function tone(signal:Float32Array,hz:number,rate:number) {
  let re=0,im=0
  for(let i=0;i<signal.length;i++) {
    const a=2*Math.PI*hz*i/rate
    const sample=signal[i]*(1-Math.cos(2*Math.PI*i/signal.length))
    re+=sample*Math.cos(a)
    im+=sample*Math.sin(a)
  }
  return 2*Math.hypot(re,im)/signal.length
}

for(const [track,offset,peaks] of [
  ['menu',27000,[106,318,951]],
  ['start',48000,[755,952,1903]],
  ['race',12000,[168,336,848]],
] as const) test(track+' · selected partials in reSIDfp and web synthesis',()=>{
  const file=readFileSync(new URL('../../assets/audio/'+track+'.wav',import.meta.url))
  const start=file.indexOf('data')+8+offset*2
  const ref=Float32Array.from({length:6000},(_,i)=>file.readInt16LE(start+i*2)/32768)
  const synth=new Synth(44100)
  synth.set({...defaults,classic:true})
  const left=new Float32Array(offset+ref.length), right=left.slice()
  let pos=0
  for(let t=1;pos<left.length;t++) {
    if(track==='menu') synth.menu()
    else synth.step(frame(track==='race'?t+97:t))
    const end=Math.min(left.length,Math.floor(t*44100*19656/985248))
    synth.render(left,right,pos,end)
    pos=end
  }
  for(const sample of [ref,left.slice(offset)]) for(const hz of peaks) {
    expect(tone(sample,hz,44100),track+' '+hz).toBeGreaterThan(.008)
  }
})

test('enhanced engines remain distinct after stereo downmix',()=>{
  for(const lane of [0,1]) {
    const synth=new Synth(48000)
    synth.set({...defaults,paused:true})
    const ride=frame(98)
    ride.engines[lane]=100
    synth.step(ride)
    const l=new Float32Array(32000),r=l.slice()
    synth.render(l,r,0,l.length)
    const mono=l.map((v,i)=>(v+r[i])/2).slice(8000)
    const low=tone(mono,80,48000),high=tone(mono,97,48000)
    expect(lane?high:low).toBeGreaterThan(.012)
    expect(lane?low:high).toBeLessThan(.001)
  }
})

test('mix changes and Q preserve music position, motor parity, fall and fire priority',()=>{
  const synth=new Synth(48000)
  for(let tick=1;tick<=104;tick++) synth.step(frame(tick))
  expect(synth.position).toBe(7)
  const ride=frame(105)
  ride.engines=[100,120]
  ride.falls[0]=45
  synth.step(ride)
  expect(synth.registers[18]).toBe(17)
  expect(synth.registers[15]).toBe(45)
  expect(synth.registers[0]+256*synth.registers[1]).toBe(2048)
  synth.set({...defaults,classic:true,paused:true})
  const fire=frame(106)
  fire.engines=ride.engines
  fire.flames[1]=32
  synth.step(fire)
  expect(synth.registers[18]).toBe(129)
  expect(synth.registers[15]).toBe(64)
  expect(synth.registers[0]+256*synth.registers[1]).toBe(1824)
  expect(synth.position).toBe(8)
  synth.set({...defaults})
  for(let n=107;n<=122;n++) synth.step(frame(n))
  expect(synth.registers[18]).toBe(33)
  expect(synth.position).toBe(24)
})

test('contact sound is enhanced only, volume gates music separately',()=>{
  for(const classic of [true,false]) {
    const synth=new Synth(44100)
    synth.set({...defaults,classic,music:0})
    const l=new Float32Array(12000),r=l.slice()
    for(let i=98;i<=121;i++) synth.step(frame(i))
    synth.render(l,r,0,l.length)
    expect(l.every(x=>x===0)).toBe(true)
    const hit=frame(122)
    hit.contact[0]=2
    synth.step(hit)
    synth.render(l,r,0,500)
    expect(l.some(x=>Math.abs(x)>.01)).toBe(!classic)
  }
})
