import { headlamp, lights, powder } from './effects'
import { Motion, articulate, machine, rigParts } from './rider'
import { animate, backdrop, themeDefs } from './seasons'
import study from './generated/day.svg?raw'
import { landscape } from './landscape'
import type { Course, Lane, Race } from './race'

const angles=[-26.565,-21.8,-14,-7,0,7,14,21.8,26.565]
const colors=['#fa5035','#25cbdf']
export function displayTime(n:number) {
  return String(Math.floor(n/100)).padStart(2,'0')+':'+String(n%100).padStart(2,'0')
}

function laneMarkup(lane:Lane,weather:string) {
  return `<g transform="translate(0 ${lane*427.5})">
    <g class="wings">
      <g transform="translate(-230 87.5)"><g clip-path="url(#wingClip)">${backdrop(weather,lane)}</g></g>
      <g transform="translate(1750 87.5) scale(-1 1)"><g clip-path="url(#wingClip)">${backdrop(weather,lane)}</g></g>
      <path d="M-230 0H0V427.5h-230ZM1520 0h230v427.5h-230Z" fill="#05172c" opacity=".76"/>
      <path d="M-202 112h174M1548 112h174" stroke="${colors[lane]}" stroke-width="5"/>
      <g text-anchor="middle" fill="#c9eeff" font-family="system-ui" font-weight="700" font-size="24">
        <text x="-115" y="91">RIDER 0${lane+1}</text><text x="1635" y="91">TIME</text>
        <text x="-115" y="246">SPEED</text><text x="1635" y="246">TOTAL</text>
      </g>
      <use href="#dial-${lane}" transform="translate(-362 127)"/>
      <g text-anchor="middle" fill="#fff6db" font-family="monospace" font-size="50" font-weight="bold">
        <text class="speed" x="-115" y="310"/>
        <text class="side-time" x="1635" y="181"/>
        <text class="side-time" x="1635" y="310"/>
      </g>
    </g>
    <use href="#hud${lane+1}"/>
    <g transform="${weather==='SNOW'?'translate(40 0) scale(.66 1)':''}">
    <g id="dial-${lane}"><use href="#hudDial"/>
    <path class="needle" fill="#fff6db" stroke="#0b2037" stroke-width="2"/>
    <circle cx="247" cy="63" r="5" fill="#0b2037"/></g>
    </g>
    <path class="active-leg" d="M390 67h104l-4 4H390Z" fill="#ffdc67"/>
    <g font-family="monospace" font-size="54" font-weight="bold" fill="#fff6db" text-anchor="middle" transform="skewX(-9)">
      ${Array.from({length:5},(_,i)=>`<text class="time" x="${451+i*126}" y="59" font-size="36"/>`).join('')}
      <text class="time" x="1140" y="70"/>
      <text class="time" x="1380" y="70"/>
    </g>
    <g transform="translate(0 87.5)" color="${colors[lane]}">
      <g clip-path="url(#sceneClip)">
        ${backdrop(weather,lane)}
        <g class="track"><use href="#course"/><use href="#course" x="10240"/></g>
        <g class="spray"/>
        ${weather==='NIGHT'?'<g class="beam" display="none"/>':''}
      </g>
      ${machine}
      <use class="fallen" href="#fire-fall"/>
    </g>
  </g>`
}

function bind(group:Element,course:Course) {
  const weather=course.weather
  const spray=group.querySelector('.spray')!
  const shine=weather==='NIGHT'?headlamp(group.querySelector('.beam')!,course):null
  if(shine) group.querySelector('.suspension')!.insertAdjacentHTML('beforeend',
    '<g stroke="none"><circle cx="70" cy="-37" r="26" fill="url(#bulbGlow)"/><ellipse cx="70" cy="-37" rx="3" ry="5" fill="#ffffec"/></g>')
  const bike=group.querySelector('.motor')!, track=group.querySelector('.track')!
  const poseRider=articulate(bike)
  const fallen=group.querySelector('.fallen')!, needle=group.querySelector('.needle')!
  const active=group.querySelector('.active-leg')!
  const digits=group.querySelectorAll('.time')
  const speed=group.querySelector('.speed')!
  const side=group.querySelectorAll('.side-time')
  return (r:ReturnType<Race['rider']>, panel:ReturnType<Race['panel']>,motion:Motion,clock:number,finish:number,outcome:number,reduced:boolean)=>{
    track.setAttribute('transform',`translate(${-5*r.scroll} 0)`)
    for(let i=0;i<5;i++) {
      digits[i].textContent=displayTime(panel.splits[i]??0)
      digits[i].setAttribute('fill',i===panel.splits.length-1?'#ffdc67':'#abc2d2')
    }
    active.setAttribute('transform',`translate(${(panel.splits.length-1)*126} 0)`)
    digits[5].textContent=displayTime(r.time)
    digits[6].textContent=displayTime(panel.total)
    speed.textContent=String(r.speed)
    side[0].textContent=digits[5].textContent
    side[1].textContent=digits[6].textContent
    const a=(r.needle-4)*0.35
    needle.setAttribute('d',`M239 58L${247+96*Math.sin(a)} ${63-48*Math.cos(a)}L255 68Z`)
    bike.setAttribute('data-state',String(r.state))
    const body=r.layers.find(l=>l.pointer>=202 && l.pointer<220)
    const person=r.layers.find(l=>l.pointer<202 || l.pointer>=220)
    const separated=person && person.pointer<202
    fallen.setAttribute('visibility',separated?'visible':'hidden')
    if(separated) fallen.setAttribute('transform',`translate(${(person.x+1)*5} ${(person.y-26)*5}) rotate(${(person.pointer-199)*45} 40 30)`)
    bike.setAttribute('visibility',body?'visible':'hidden')
    motion.spray.draw(spray,clock,r.scroll,weather==='SNOW',reduced)
    if(!body) {
      shine?.(0,0,0,0,false)
      return
    }
    const pose=(body.pointer-202)>>1
    const y=5*(64-r.height-motion.rollUp)-(pose===1 ? 1 : 0)
    const night=weather==='NIGHT', snow=weather==='SNOW', mounted=!!person && !separated
    const fixed=mounted && night && pose===0
    const transform=fixed?'':snow && pose===0?' matrix(.875 -.4375 .4375 .875 0 0)':` rotate(${angles[pose]})`
    const travel=poseRider(motion,clock,finish,outcome,mounted,fixed,reduced)
    shine?.(r.scroll,y,angles[pose],travel,mounted)
    bike.setAttribute('transform',`translate(280 ${y})`+transform)
  }
}

export class VectorView {
  private motion=[new Motion(),new Motion()]
  private reduced=matchMedia('(prefers-reduced-motion: reduce)')
  step(race:Race) {
    this.motion[0].step(race,0)
    this.motion[1].step(race,1)
    // State 0 starts at the line, before coasting to a stop. Celebrate
    // immediately, then resolve ties, penalties and the final series total.
    const upper=race.memory[0x42]<=1,lower=race.memory[0x43]<=1
    if(!upper && !lower) return
    const score=(lane:Lane)=>race.previous.length===4?race.panel(lane).total:race.time(lane)
    const result=upper && lower ? Math.sign(score(1)-score(0)) : upper?1:-1
    for(const lane of [0,1] as const) {
      const m=this.motion[lane],outcome=(lane===0?upper:lower)?(lane===0?result:-result):0
      if(m.gesture && Math.sign(m.gesture)!==outcome)
        m.gesture=Math.sign(m.gesture)*Math.max(0,Math.min(33,Math.abs(m.gesture))-3)
      else m.gesture=outcome*Math.min(64,Math.abs(m.gesture)+1)
    }
  }
  private update:ReturnType<typeof animate>
  private lanes: ReturnType<typeof bind>[]
  constructor(private host:HTMLElement,course:Course) {
    // All imported paths belong to the local, trusted project study.
    const svg=new DOMParser().parseFromString(study,'image/svg+xml').documentElement
    const defs=Array.from(svg.querySelectorAll('defs'))
    const ground=svg.querySelector('#ground')!
    const ramp=ground.innerHTML.split('Take-off slope and cutaway -->')[1].split('<use')[0]
    ground.remove()
    svg.querySelector('#hudBase path[d^="M-1 40H101"]')?.remove()
    svg.querySelector('#hudDial path:last-of-type')!.remove()
    for(const use of svg.querySelectorAll('#hudBase use')) {
      if(['#hudCurrent','#hudEmpty','#hudSum','#hudDial'].includes(use.getAttribute('xlink:href')!)) use.remove()
    }
    host.innerHTML=`<svg viewBox="0 0 1520 855" aria-label="Race" role="img">
      ${defs.map(d=>d.outerHTML).join('')}
      <defs>
        ${themeDefs(course.weather)}
        ${powder(course.weather==='SNOW')}
        ${course.weather==='NIGHT'?lights:''}
        <clipPath id="wingClip"><rect width="230" height="340"/></clipPath>
        <pattern id="checks" width="22" height="22" patternUnits="userSpaceOnUse">
          <rect width="22" height="22" fill="white"/><path d="M0 0H11V11H0ZM11 11H22V22H11Z" fill="#172b42"/>
        </pattern>
        <g id="takeoff">${ramp}</g>
        <g id="course">${landscape(course)}</g>
      </defs>
      ${laneMarkup(0,course.weather)}${laneMarkup(1,course.weather)}
    </svg>`
    host.querySelector('svg > defs')!.insertAdjacentHTML('beforeend',rigParts(host,course.weather))
    this.lanes=Array.from(host.querySelectorAll(':scope > svg > g'),group=>bind(group,course))
    this.update=animate(host)
  }
  preview(left:number) {
    const svg=this.host.querySelector('svg')!
    svg.setAttribute('viewBox','0 87.5 1520 340')
    svg.setAttribute('aria-label','Course preview')
    svg.querySelector('.track')!.setAttribute('transform','translate('+(-40*left)+' 0)')
    this.update(27)
  }
  draw(race:Race) {
    this.update(race.ticks)
    const panels=[race.panel(0),race.panel(1)]
    for(const lane of [0,1] as const) {
      const motion=this.motion[lane]
      this.lanes[lane](race.rider(lane),panels[lane],motion,race.ticks,Math.abs(motion.gesture),
        Math.sign(motion.gesture),this.reduced.matches)
    }
  }
}
