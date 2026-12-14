import { test,expect,vi } from 'vitest'
import type { Message } from '../src/processor'
import { Synth,defaults } from '../src/synth'
import { PAL } from '../src/race'

// Drive the production processor with the 128-sample blocks used by Chromium.
test.each([44100,48000])('PAL timing and changing the mix at %i Hz',async rate=>{
  vi.resetModules()
  const {Synth:Live}=await import('../src/synth')
  class Base {
    port={onmessage:(_event:{data:Message})=>{}}
  }
  type Worklet=Base & {process:(inputs:never[],outputs:Float32Array[][])=>boolean}
  let processor:Worklet
  vi.stubGlobal('AudioWorkletProcessor',Base)
  vi.stubGlobal('sampleRate',rate)
  vi.stubGlobal('registerProcessor',(_:string,ctor:new()=>Worklet)=>{processor=new ctor()})
  const step=vi.spyOn(Live.prototype,'step')
  const menu=vi.spyOn(Live.prototype,'menu')
  try {
    await import('../src/processor')
    const send=(data:Message)=>processor.port.onmessage({data})
    const channels=[new Float32Array(128),new Float32Array(128)]
    const block=()=>processor.process([], [channels])
    const frames=Math.ceil(rate*2/128)
    for(let i=0;i<frames;i++) block()
    expect(menu).toHaveBeenCalledTimes(Math.ceil(frames*128*PAL/rate))
    send({type:'start'})
    let sent=0
    for(let i=0;i<frames;i++) {
      const expected=Math.ceil((i+1)*128*PAL/rate)
      while(sent<expected) {
        const tick=++sent
        send({type:'step',frame:{tick,parity:tick&1,engines:[200,150],
          falls:[-1,-1],flames:[0,0],contact:[0,0]}})
      }
      if(i===300) send({type:'mix',values:{...defaults,classic:true}})
      block()
      expect(step.mock.calls.length).toBe(expected)
    }
    expect(step.mock.calls.map(([r])=>r.tick)).toEqual(Array.from({length:sent},(_,i)=>i+1))
    expect((step.mock.contexts.at(-1) as Synth).position).toBe(sent-97)
  } finally {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  }
})
