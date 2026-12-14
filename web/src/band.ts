import type { Writes } from './score'

const tau=2*Math.PI
const sidHz=985248/16777216

// Round only the discontinuities of the saw and pulse, retaining their overtones.
function edge(p:number,d:number) {
  if(p<d) {const t=p/d-1;return -t*t}
  if(p>1-d) {const t=(p-1)/d+1;return t*t}
  return 0
}
function saw(p:number,d:number) {return 2*p-1-edge(p,d)}
function pulse(p:number,d:number,width:number) {
  const shifted=p-width
  return (shifted<0?2:-2)*(shifted<0?1-width:width)+edge(p,d)-edge(shifted<0?shifted+1:shifted,d)
}

class StringVoice {
  private p=0
  private step=0
  private gain=0
  private sustain=0
  private decay=1
  constructor(private rate:number) {}
  pick(hz:number,gain:number,seconds:number) {
    this.step=hz/this.rate
    this.sustain=hz>0?gain:0
    this.decay=Math.exp(-1/(seconds*this.rate))
  }
  play(width=0) {
    this.gain+=.092*(this.sustain-this.gain)
    this.sustain*=this.decay
    this.p+=this.step
    if(this.p>=1) this.p--
    return this.gain*(width?pulse(this.p,this.step,width):saw(this.p,this.step))
  }
}

// Two separately detuned takes. Saturate the root and fifth together,
// then remove DC and tame the top end like a close-miked cabinet.
class Guitar {
  private root:StringVoice
  private fifth:StringVoice
  private dc=0
  private cone=0
  private mid=0
  private presence:number
  private treble:number
  constructor(rate:number,private tuning:number) {
    // Run the nonlinear stage at double rate, then filter before decimation.
    this.root=new StringVoice(rate*2)
    this.fifth=new StringVoice(rate*2)
    this.treble=1-Math.exp(-tau*6300/(2*rate))
    this.presence=1-Math.exp(-tau*1550/(2*rate))
  }
  pick(hz:number,open:boolean) {
    const length=open ? .17 : .022
    this.root.pick(hz*this.tuning,1,length)
    this.fifth.pick(hz*this.tuning*1.5,open ? .86 : .61,length)
  }
  private drive() {
    const x=9*(this.root.play()+this.fifth.play())
    const amp=x/(1+Math.abs(x))
    this.dc+=.004*(amp-this.dc)
    this.cone+=this.treble*(amp-this.dc-this.cone)
    this.mid+=this.presence*(this.cone-this.mid)
    return this.cone+.68*(this.cone-this.mid)
  }
  sample() {
    return .5*(this.drive()+this.drive())
  }
}

const riffs=['xx-x--x-xx-x--xx','x-xx---xx-xx--x-','xxxxxxxxxx-x--xx','xx-x--xxx-x-x---']

// A sixteenth is seven PAL ticks in the menu and eight on the course.
// Each part follows the actual pitch writes, before engine and crash overrides.
export class Band {
  private lead:StringVoice
  private upper:StringVoice
  private double:StringVoice
  private bass:StringVoice
  private guitarL:Guitar
  private guitarR:Guitar
  private subPhase=0
  private subStep=0
  private sub=0
  private subDecay:number
  private root=0
  private delay:Float32Array
  private index=0
  private distance=0
  private delayTone=0
  private leadBody=0
  private crossover:number
  left=0
  right=0
  constructor(private rate:number) {
    this.crossover=1-Math.exp(-tau*3200/rate)
    this.lead=new StringVoice(rate)
    this.upper=new StringVoice(rate)
    this.double=new StringVoice(rate)
    this.bass=new StringVoice(rate)
    this.guitarL=new Guitar(rate,.996)
    this.guitarR=new Guitar(rate,1.004)
    this.delay=new Float32Array(Math.ceil(rate*.5))
    this.subDecay=Math.exp(-5/rate)
  }
  note(tick:number,race:boolean,events:Writes) {
    // The title has a three-note pickup. The first downbeat is at tick 23.
    const spacing=race?8:7
    const elapsed=tick-(race?8:23)
    if(elapsed%spacing) return
    const step=elapsed/spacing
    const beat=step&15,bar=(step>>4)&15
    this.distance=Math.round(3*spacing*this.rate*19656/985248)
    for(let i=0;i<events.length;i+=2) {
      const reg=events[i]
      if(reg!==0 && reg!==7 && reg!==14) continue
      const hz=(events[i+1]+256*events[i+3])*sidHz
      if(reg===14) {
        this.root=race?hz/2:hz
      } else {
        this.lead.pick(hz,beat%4 ? .53 : .62,race ? .32 : .145)
        this.upper.pick(hz*1.998,beat%4 ? .13 : .19,.064)
        this.double.pick(hz*.5016,bar>=8 ? .39 : .32,race ? .24 : .11)
      }
    }
    if(step<0) return
    const open=beat===0 || beat===8 || (beat===12 && bar%4===3)
    const chug=riffs[bar%4][beat]==='x'
    if(chug) {
      this.bass.pick(this.root*2,open ? .26 : .19,open ? .11 : .058)
      this.subStep=this.root/this.rate
      this.sub=open ? .39 : .27
      this.guitarL.pick(this.root,open)
      this.guitarR.pick(this.root,open)
    }
  }
  sample() {
    this.subPhase+=this.subStep
    if(this.subPhase>=1) this.subPhase--
    const grit=this.bass.play(.36)
    const bass=this.sub*Math.sin(tau*this.subPhase)+1.85*grit/(1+2.6*Math.abs(grit))
    this.sub*=this.subDecay
    const signal=this.lead.play()+this.upper.play(.28)
    this.leadBody+=this.crossover*(signal-this.leadBody)
    const melody=signal+.72*(signal-this.leadBody)
    const octave=this.double.play(.31)
    const a=this.guitarL.sample(), b=this.guitarR.sample()
    const echo=this.delay[this.index]
    this.delayTone+=.35*(echo-this.delayTone)
    this.delay[this.index]=.22*melody+.23*this.delayTone
    if(++this.index>=this.distance) this.index=0
    this.left=bass+melody+.42*octave+.45*a+.035*b+.22*this.delayTone
    this.right=bass+.69*melody+octave+.035*a+.45*b+this.delayTone
  }
}
