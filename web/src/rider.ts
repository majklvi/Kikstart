import { Spray } from './effects'
import { columns, type Lane, type Race } from './race'

const clamp=(x:number,min:number,max:number)=>Math.max(min,Math.min(x,max))
const signed=(n:number)=>(n<<24)>>24
const rad=Math.PI/180
function ease(t:number) {
  t=clamp(t,0,1)
  return t*t*(3-2*t)
}

// Rear axle is 56 pixels ahead of the viewport. Only round abrupt steps
// that the raised front wheel clears, never ordinary ramps or jumps.
function nextStep(race:Race,lane:Lane,height:number) {
  const m=race.memory,axle=8*m[0x40+lane]+m[0x54+lane]+56
  const sample=(x:number)=>columns[race.course.ids[(x>>3)&255]].heights[(x>>1)&3]
  for(let x=(axle|1)+1;x<=axle+56;x+=2) {
    const gap=sample(x)-height
    if(gap>=4 && gap<=8 && sample(x-2)===height) return {distance:x-axle,gap}
  }
}

// Presentation only. Advance once per PAL tick, including in pixel mode.
export class Motion {
  spray=new Spray()
  compression=0
  lean=0
  rollUp=0
  stance=0
  bend=0
  extension=0
  private legSpeed=0
  private apex=0
  private brace=0
  private pull=0
  wheelAngle=0
  falls=0
  gesture=0
  private scroll=2000
  private crashed=false
  private hold=0
  private velocity=0
  private height=8
  private rise=0
  private pitch=0
  private airborne=false
  // Leg travel relative to the pegs, independent of the fork. Extend while
  // pulling up, then settle lower once the front wheel is held steady.
  private legs(state:number,height:number,pitch:number,lift:number,landed:boolean) {
    if(state!==7 && state!==8) {
      this.extension=this.legSpeed=this.brace=this.pull=0
      return
    }
    if(state===8) {
      this.apex=this.airborne?Math.max(height,this.apex):height
      this.pull=0
    } else if(landed) {
      // Use the entire descent: the last PAL sample may already be level.
      const impact=clamp((this.apex-height)/30,0,1)
      this.legSpeed-=1+4.4*impact
      this.brace=4+6*impact
    } else {
      this.pull=clamp(this.pull*.8+Math.max(0,this.pitch-pitch)*3.2,0,9)
    }
    const drop=this.apex-height
    const target=state===8 ? 5+10*ease(drop/12) :
      Math.max(this.brace,Math.min(1,lift/4)*(6+this.pull))
    this.legSpeed=.67*this.legSpeed+.13*(target-this.extension)
    this.extension=clamp(this.extension+this.legSpeed,0,16)
    this.brace*=.92
  }
  step(race:Race,lane:Lane) {
    const m=race.memory,state=m[0x42+lane]
    // Scroll wraps at the start. Ignore relocation during recovery.
    const scroll=8*m[0x40+lane]+m[0x54+lane]
    const distance=(scroll-this.scroll+2048)%2048
    if(distance<=4 && (state===7 || state===8 || state===0))
      this.wheelAngle=(this.wheelAngle+distance*5/20/rad)%360
    this.scroll=scroll
    // Normal tumble (5) or the two-stage crash (9 -> 6).
    const crashing=state===5 || state===9 || state===6
    if(crashing && !this.crashed) this.falls++
    this.crashed=crashing
    const height=m[0x48+lane],pitch=signed(m[0x4e+lane]),slope=signed(m[0x52+lane])
    const step=state===7 && pitch<=-4 ? nextStep(race,lane,height) : undefined
    const oldRoll=this.rollUp
    this.rollUp=step ? step.gap*ease(1-step.distance/12) : 0
    const rise=height+this.rollUp-this.height-oldRoll
    // Keep the rider on the pegs between successive ledges. The pelvis
    // lags the rising chassis, then the legs extend again on the flat.
    if(step) this.hold=58
    else if(state!==7 || pitch>-3) this.hold=0
    else if(this.hold) this.hold--
    this.stance+=((this.hold?1:0)-this.stance)*.18
    this.bend+=clamp(rise*2.15,0,4)*this.stance-.18*this.bend
    this.bend=Math.min(this.bend,11*this.stance)
    if(state!==7 && state!==8) this.bend=this.stance=0
    const landed=state===7 && this.airborne
    this.spray.step(race,lane,landed)
    const lift=clamp(slope-pitch,0,8)
    this.legs(state,height,pitch,lift,landed)
    const target=state===7 ? clamp(-2.6*slope-1.6*lift,-14,24) :
      state===8 ? (height>39?19:8) : 0
    const balanced=target+(26-target)*this.stance
    this.lean+=(.27-.13*this.stance)*(balanced-this.lean)
    if(state===7 || state===8) {
      // The chassis lags a raised wheel. A landing adds a short damped impulse.
      const shock=landed ? 3.8+Math.max(0,-this.rise)*.5 :
        state===7 ? clamp((rise-this.rise)*1.45+Math.abs(pitch-this.pitch)*.36,-2,3) : 0
      const rest=state===8 ? -2 : .8
      this.velocity=.69*this.velocity+.18*(rest-this.compression)+shock
      this.compression=clamp(this.compression+this.velocity,-3,7)
    } else {
      this.velocity=this.compression=0
    }
    this.height=height
    this.rise=rise
    this.pitch=pitch
    this.airborne=state===8
  }
}

// The project study groups both wheels, fork, swingarm, chassis and legs in
// one symbol. Split it once at mount time so the axles can stay on the profile.
export function rigParts(svg:Element,weather:string) {
  const part=(id:string,...indices:number[])=>{
    const nodes=svg.querySelector('#'+id)!.children
    return indices.map(i=>nodes[i].outerHTML).join('')
  }
  const wheels=weather==='SNOW'?'ice-frame':weather==='NIGHT'?'dark-frame':'frame'
  return `<g id="wheel">${part(wheels,0)}
      <!-- Asymmetric sectors remain readable when the fine spokes alias at speed. -->
      <circle r="11.5" fill="#192d41" stroke="#e0f3eb" stroke-width="1.6"/>
      <path d="M0 0L-10-5M0 0L9-7M0 0L3 11" fill="none" stroke="#aed5db" stroke-width="3"/>
      <path d="M-15 0A15 15 0 0 1 0-15" fill="none" stroke="#ffb02c" stroke-width="4"/>
      <path d="M5-14L8-13M7 13L12 9" stroke="#fff9db" stroke-width="2.8"/>
      <circle r="4" fill="#627f94" stroke-width="1.5"/><circle r="1.8" fill="#fffadc" stroke="none"/>
    </g>
    <g id="swing">${part('frame',2,3,9,10)}</g>
    <g id="fork">${part('frame',12,13,14)}</g>
    <g id="chassis">${part('frame',4,5,6,7,8,11,15,16,17,18,19,20,21,22,23,24)}
      ${weather==='NIGHT'?part('dark-frame',25,26):''}</g>
    <g id="racer-legs">${part('frame',28,29)}</g>
    <g id="knee-pad">${part('frame',30)}</g>
    <g id="jacket">${part('bike',1,2,3)}</g>
    <g id="frontHelmet" stroke-width="2.3">
      <path d="M33-78Q30-92 44-93Q58-92 56-78L52-70H36Z" fill="#fff9df"/>
      <path d="M32-86L38-92H50L56-86L52-81H36Z" fill="currentColor"/>
      <g class="visor">
      <path d="M32-83Q44-86 56-83L54-76L44-78L34-76Z" fill="#112239"/>
      <path d="M35-82Q44-84 53-82L52-78L44-80L36-78Z" fill="#ffb332" stroke="none"/>
      <path d="M37-81L41-82M47-82L49-82" stroke="#fff8d5" stroke-width="1.6"/>
      <path d="M36-72L44-78L52-72L48-68H40Z" fill="currentColor"/>
      <path d="M41-73H47M42-71H46" stroke-width="1.5"/>
      <path d="M29-86Q44-91 59-86L55-83Q44-86 33-83Z" fill="currentColor"/>
      </g>
    </g>
    <g id="glove" stroke-width="2">
      <path d="M-5 3L-6-3L-3-6H4L6-2L4 4L-1 6Z" fill="#23384e"/>
      <path d="M-4-1L-3-4H3L4-1Z" fill="#fff1ce" stroke="none"/>
    </g>`
}

export const machine=`<g class="motor" visibility="hidden" stroke="#101d30" stroke-linejoin="round" stroke-linecap="round">
  <g class="mount">
    <use class="rearWheel" href="#wheel"/>
    <g transform="translate(80 0)"><use class="frontWheel" href="#wheel"/></g>
    <use class="swing" href="#swing"/>
    <use class="fork" href="#fork"/>
    <g class="suspension">
      <use href="#chassis"/>
      <g class="pilot">
        <path class="farArm" fill="none" stroke="#1b344c" stroke-width="8"/>
        <path class="legOutline" stroke-width="16" fill="none"/>
        <path class="trousers" stroke="#fff2c7" stroke-width="11" fill="none"/>
        <path class="seam" stroke="#93b9bd" stroke-width="3"/>
        <use href="#racer-legs"/>
        <g class="knee"><use href="#knee-pad"/><g class="kneeWear"/></g>
        <g class="bootWear"/>
        <g class="torso">
          <use href="#jacket"/>
          <g class="jacketWear"/>
          <g class="head">
            <use class="profile" href="#helmet"/>
            <g class="helmetWear"/>
            <g class="camera"></g>
          </g>
        </g>
        <path class="sleeveEdge" fill="none" stroke-width="11"/>
        <path class="sleeve" fill="none" stroke="currentColor" stroke-width="6.5"/>
        <circle class="elbow" r="3.5" stroke-width="1.5" fill="#fff2c7"/>
        <use class="hand" href="#glove"/>
      </g>
    </g>
  </g>
</g>`

// Small patches stay in each part's local coordinates as the rider moves.
function wear(node:(name:string)=>Element) {
  const patches=[
    ['jacketWear',25,-51],['kneeWear',42,-30],['helmetWear',39,-79],['bootWear',29,-13],
    ['jacketWear',29,-62],['helmetWear',43,-87],['jacketWear',32,-48],['bootWear',32,-20],
    ['helmetWear',51,-73],['jacketWear',24,-57],['kneeWear',44,-31],['helmetWear',41,-74],
    ['jacketWear',33,-67],['bootWear',35,-9],['helmetWear',37,-83],['jacketWear',30,-55],
  ] as const
  let applied=0
  return (falls:number)=>{
    while(applied<falls) {
      const [part,x,y]=patches[applied%patches.length]
      const extra=applied>=patches.length
      const angle=++applied*137.5
      const offset=extra?'translate(2.5 0) scale(.6)':''

      node(part).insertAdjacentHTML('beforeend',`<g transform="translate(${x} ${y}) rotate(${angle}) ${offset}" stroke="none">
        <path d="M-4 0L-2-2 0-1 3-3 2 0 4 1 0 2-1 3-3 2Z" fill="#613524" opacity=".91"/>
        <circle cx="-3" cy="-3.4" r="1" fill="#a16b3f"/>
        <circle cx="3" cy="3" r=".9" fill="#663825"/>
        <path d="M-2 1L3-2 0 1Z" fill="#ffe2aa"/>
        <path d="M-3 0L2-3M0 2L3 0" fill="none" stroke="#f8dfaf" stroke-width=".65"/>
      </g>`)
    }
  }
}

export function articulate(bike:Element) {
  const node=(name:string)=>bike.querySelector('.'+name)!
  const rear=node('rearWheel'),front=node('frontWheel'),dirty=wear(node)
  const mount=node('mount'),pilot=node('pilot'),spring=node('suspension')
  const swing=node('swing'),fork=node('fork'),torso=node('torso'),head=node('head')
  const leg=node('legOutline'),trousers=node('trousers'),seam=node('seam'),knee=node('knee')
  const camera=node('camera'),profile=node('profile'),arm=node('sleeve'),edge=node('sleeveEdge')
  const helmet=bike.closest('svg')!.querySelector('#frontHelmet')!
  camera.innerHTML=helmet.innerHTML
  camera.setAttribute('stroke-width','2.3')
  const visor=node('visor')
  const hand=node('hand'),elbow=node('elbow'),far=node('farArm')
  return (motion:Motion,clock:number,finish:number,outcome:number,mounted:boolean,fixed:boolean,reduced:boolean)=>{
    mount.setAttribute('transform',fixed?'matrix(.875 -.4375 .4375 .875 0 0)':'')
    const spin=`rotate(${motion.wheelAngle})`
    rear.setAttribute('transform',spin)
    front.setAttribute('transform',spin)
    dirty(motion.falls)
    pilot.setAttribute('display',mounted?'inline':'none')
    const ready=ease((clock-53)/32)
    const pump=outcome>0 && !reduced ? Math.sin(Math.max(0,finish-24)*.29)*Math.exp(-Math.max(0,finish-24)*.05):0
    const win=outcome>0?ease(finish/23):0
    const loss=outcome<0?ease(finish/33):0
    const travel=reduced?0:motion.compression+ready*(clock<98?2:0)+loss*2
    spring.setAttribute('transform',`translate(0 ${travel})`)
    swing.setAttribute('transform',`rotate(${Math.atan(travel/34)/rad})`)
    fork.setAttribute('transform',`scale(1 ${1-travel/35})`)
    if(!mounted) return travel
    const stance=motion.stance
    const extension=motion.extension*(1-stance)
    // Fold forward at the hip as the legs straighten to keep the grips in reach.
    const tuck=Math.max(0,extension-5)*1.45
    const lean=clock<98 ? -14+ready*18 : motion.lean+tuck-22*win+41*loss+2*pump
    const hipX=26+stance*7+extension*.26
    const hipY=-44-stance*16+motion.bend-extension
    // Two equal 25-unit links from hip to ankle. Choose the forward knee.
    const vx=30-hipX,vy=-11-hipY
    const reach=Math.sqrt(Math.max(0,25*25/(vx*vx+vy*vy)-.25))
    const kx=hipX+vx/2+vy*reach,ky=hipY+vy/2-vx*reach
    const limb=`M${hipX} ${hipY}L${kx} ${ky}L30 -11`
    leg.setAttribute('d',limb)
    trousers.setAttribute('d',limb)
    seam.setAttribute('d',`M${hipX-2} ${hipY+2}L${kx-5} ${ky}`)
    knee.setAttribute('transform',`translate(${kx-42} ${ky+30})`)
    torso.setAttribute('transform',`rotate(${lean} ${hipX} ${hipY}) translate(${hipX-26} ${hipY+44})`)
    const turn=ease((clock-36)/22)
    const look=(1-turn)*(reduced?0:1)
    head.setAttribute('transform',`rotate(${-lean*.46+46*loss} 44 -80)`)
    camera.setAttribute('display',look>.1?'inline':'none')
    visor.setAttribute('transform',`translate(${44+turn*9} 0) scale(${1-.38*turn} 1) translate(-44 0)`)
    profile.setAttribute('display',look>.1?'none':'inline')
    // Hinge at the hip. The near elbow bends between the moving shoulder
    // and a hand locked to the grip until the victory salute.
    const c=Math.cos(lean*rad),s=Math.sin(lean*rad)
    const x=hipX+12*c+22*s,y=hipY+12*s-22*c
    far.setAttribute('d',`M${x} ${y}Q${x+4} -47 64 -49`)
    const hx=59-51*win-17*Math.sin(win*Math.PI),hy=-49-48*win+4*pump+17*Math.sin(win*Math.PI)
    const dx=hx-x,dy=hy-y,len=Math.hypot(dx,dy)
    const bend=Math.sqrt(Math.max(0,17*17-len*len/4))*(1-.5*loss)
    const ex=(x+hx)/2-dy*bend/Math.max(1,len),ey=(y+hy)/2+dx*bend/Math.max(1,len)
    const path=`M${x} ${y}L${ex} ${ey}L${hx} ${hy}`
    arm.setAttribute('d',path)
    edge.setAttribute('d',path)
    elbow.setAttribute('cx',String(ex))
    elbow.setAttribute('cy',String(ey))
    hand.setAttribute('transform',`translate(${hx} ${hy}) rotate(${-30*win}) scale(${1+.35*win})`)
    return travel
  }
}
