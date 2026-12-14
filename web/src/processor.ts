import { Synth, defaults, type Mix } from './synth'
import type { Ride } from './score'

declare const sampleRate:number
declare class AudioWorkletProcessor { port:MessagePort }
declare function registerProcessor(name:string,processor:typeof AudioWorkletProcessor):void

export type Message={type:'menu'|'start'|'finish'}|{type:'mix',values:Mix}|{type:'step',frame:Ride}

class KikstartProcessor extends AudioWorkletProcessor {
  private synth=new Synth(sampleRate)
  private queue:Ride[]=[]
  private remaining=0
  private fraction=0
  private menu=true
  private tail:number|null=null
  private mix=defaults
  constructor() {
    super()
    this.port.onmessage=({data}:{data:Message})=>{
      if(data.type==='mix') {
        this.mix=data.values
        this.synth.set(this.mix)
      } else if(data.type==='finish') {
        // Drain queued PAL frames first. Five seconds covers ten decay
        // constants of the slowest race SID voice and the stereo echoes.
        this.tail=5*sampleRate
      } else if(data.type==='step') {
        this.queue.push(data.frame)
        // Keep all writes when a delayed browser sends several ticks at once.
        if(this.queue.length>5) this.synth.step(this.queue.shift()!)
      } else {
        this.menu=data.type==='menu'
        this.tail=null
        this.synth=new Synth(sampleRate)
        this.synth.set(this.mix)
        this.queue.length=0
        this.remaining=this.fraction=0
      }
    }
  }
  process(_inputs:Float32Array[][],outputs:Float32Array[][]) {
    const [left,right]=outputs[0]
    let i=0
    while(i<left.length) {
      if(!this.remaining) {
        if(this.menu) this.synth.menu()
        else if(this.queue.length) this.synth.step(this.queue.shift()!)
        else {
          // A temporary gap between ticks must not count as a finish.
          // Web Audio provides zeroed output buffers for silent blocks.
          const n=Math.min(left.length-i,this.tail??Infinity)
          if(n) this.synth.render(left,right,i,i+n)
          if(this.tail!==null) this.tail-=n
          break
        }
        this.fraction+=sampleRate*19656
        this.remaining=Math.floor(this.fraction/985248)
        this.fraction%=985248
      }
      const n=Math.min(left.length-i,this.remaining)
      this.synth.render(left,right,i,i+n)
      this.remaining-=n
      i+=n
    }
    return true
  }
}
registerProcessor('kikstart-sid',KikstartProcessor)
