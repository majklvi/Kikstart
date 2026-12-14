import { Band } from './band'
import { effects, init, menuTick, motor, raceTick, startTick, type Ride, type Writes } from './score'

export type Mix={classic:boolean,music:number,fx:number,paused:boolean,enabled:boolean}
export const defaults:Mix={classic:false,music:.55,fx:.72,paused:false,enabled:true}
const tau=2*Math.PI
const clock=985248
const rates=[.002,.008,.016,.024,.038,.056,.068,.08,.1,.25,.5,.8,1,3,5,8]

// SID and the extended arrangement advance together even when one is inaudible.
class Voice {
  private phase=0
  private step=0
  private level=0
  private attack=false
  private gate=false
  private decay=1
  private rise=1
  private wave=0
  private seed=0x5ca7
  private noise=0
  value=0
  fx=false
  constructor(private rate:number) {}
  write(reg:Uint8Array,i:number,v:number,fx:boolean) {
    reg[i]=v
    const base=i-i%7
    if(i%7<2) this.step=(reg[base]+256*reg[base+1])*clock/16777216/this.rate
    if(i%7!==4) return
    this.wave=v&240
    const gate=!!(v&1)
    if(gate && !this.gate) {
      this.attack=true
      this.fx=fx
      const ad=reg[base+5]
      this.rise=1/(rates[ad>>4]*this.rate)
      this.decay=reg[base+6]===240 ? 1 : Math.exp(-1/(rates[ad&15]*this.rate))
    }
    this.gate=gate
  }
  sample() {
    this.phase+=this.step
    if(this.phase>=1) this.phase--
    if(!this.gate) this.level*=.975
    else if(this.attack) {
      this.level=Math.min(1,this.level+this.rise)
      if(this.level===1) this.attack=false
    } else this.level*=this.decay
    const p=this.phase
    let x=0
    if(this.step>0) switch(this.wave) {
      case 16: x=1-4*Math.abs(p-.5);break
      case 32: x=2*p-1;break
      case 64: x=p<.5?1:-1;break
      case 128:
        if(p<this.step || Math.floor(p*16)!==Math.floor((p-this.step)*16)) {
          this.seed=(Math.imul(this.seed,1664525)+1013904223)|0
          this.noise=this.seed/2147483648
        }
        x=this.noise
    }
    this.value=x*this.level
  }
}

class Bike {
  private phase=0
  private hz=0
  private speed=0
  private impact=0
  private seed=245
  private tone=0
  private level=0
  constructor(private lane:number,private rate:number) {}
  set(speed:number,contact:number) {
    this.speed=speed
    if(contact) {
      this.impact=contact===1 ? .7 : .4
      this.tone=contact
    }
  }
  sample() {
    this.hz+=.0015*((this.lane?46:37)+this.speed*(this.lane ? .51 : .43)-this.hz)
    this.level+=.002*((this.speed ? .22+.0014*this.speed : 0)-this.level)
    this.phase=(this.phase+this.hz/this.rate)%1
    const p=this.phase*tau
    // A lower, uneven firing pattern above and a brighter twin below.
    const engine=this.lane ? .42*Math.sin(p)+.42*Math.sin(p*2)+.16*Math.sin(p*4) :
      .67*Math.sin(p)+.23*Math.sin(p*3)+.1*Math.sin(p*5)
    let hit=0
    if(this.impact>.0001) {
      this.seed=Math.imul(this.seed,16807)|0
      const noise=this.seed/2147483648
      hit=this.impact*(this.tone===2?noise:this.tone===3?Math.sin(5*p):.5*noise+.5*Math.sin(2*p))
      this.impact*=1-(this.tone===2?20:38)/this.rate
    }
    return this.level*engine+hit
  }
}

export class Synth {
  private regs=new Uint8Array(25)
  private voices:Voice[]
  private bikes:Bike[]
  private songTick=0
  private race=false
  private target={...defaults}
  private started=false
  private blend=0
  private music=0
  private fx=0
  private low=0
  private band:Band
  constructor(rate:number) {
    this.band=new Band(rate)
    this.voices=[0,1,2].map(()=>new Voice(rate))
    this.bikes=[0,1].map(i=>new Bike(i,rate))
    this.write(init('menu'),false)
  }
  get position() {return this.songTick}
  get registers() {return this.regs.slice()}
  set(mix:Mix) {this.target=mix}
  private write(events:Writes,fx:boolean) {
    for(let i=0;i<events.length;i+=2) {
      const reg=events[i]
      if(reg<21) this.voices[Math.floor(reg/7)].write(this.regs,reg,events[i+1],fx)
      else this.regs[reg]=events[i+1]
    }
  }
  menu() {
    if(!this.target.paused) this.score(false)
  }
  private score(race:boolean) {
    const events=(race?raceTick:menuTick)(++this.songTick)
    this.write(events,false)
    this.band.note(this.songTick,race,events)
  }
  step(frame:Ride) {
    if(frame.tick<=97) {
      if(frame.tick===1) this.write(init('start'),true)
      this.write(startTick(frame.tick),true)
      return
    }
    if(!this.race) {
      this.race=true
      this.songTick=0
      this.write(init('race'),false)
    }
    this.write(motor(frame.engines[frame.parity],frame.parity),true)
    if(!this.target.paused) this.score(true)
    this.write(effects(frame),true)
    for(let i=0;i<2;i++) this.bikes[i].set(frame.engines[i],frame.contact[i])
  }
  render(left:Float32Array,right:Float32Array,start:number,end:number) {
    const mix=this.target
    if(!this.started) {this.blend=Number(mix.classic);this.started=true}
    const music=mix.enabled && !mix.paused?mix.music:0
    const effects=mix.enabled?mix.fx:0
    for(let i=start;i<end;i++) {
      this.blend+=.001*(Number(mix.classic)-this.blend)
      this.music+=.003*(music-this.music)
      this.fx+=.003*(effects-this.fx)
      let mono=0,l=0,r=0
      for(let j=0;j<3;j++) {
        const voice=this.voices[j]
        if(!mix.paused || voice.fx || this.music>.001) voice.sample()
        const gain=voice.fx?this.fx:this.music
        mono+=voice.value*gain
        if(voice.fx && (!this.race || j!==0)) {
          l+=voice.value*gain*(j===1 ? .77 : 1)
          r+=voice.value*gain*(j===0 ? .77 : 1)
        }
      }
      if(this.race) {
        const first=this.bikes[0].sample()*this.fx
        const second=this.bikes[1].sample()*this.fx
        l+=first+.5*second
        r+=second+.5*first
      }
      if(this.songTick && (!mix.paused || this.music>.001)) this.band.sample()
      l+=1.92*this.music*this.band.left
      r+=1.92*this.music*this.band.right
      // Preserve more of the saw edge. Keep headroom for simultaneous engines and fire.
      this.low+=.82*(mono-this.low)
      const dry=.23*this.blend*this.low
      const wet=.23*(1-this.blend)
      left[i]=dry+wet*limit(l)
      right[i]=dry+wet*limit(r)
    }
  }
}

function limit(x:number) {
  const peak=Math.abs(x)
  if(peak<=2.6) return x
  return Math.sign(x)*(2.6+1.6*(peak-2.6)/(peak-1))
}
