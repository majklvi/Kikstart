import { columns, type Race, type Lane, type Course } from './race'

// Keep the spray in world space so it stays behind when the bike accelerates.
export class Spray {
  private bursts:{tick:number,points:{x:number,y:number}[],landing:boolean}[]=[]
  private rolling=false
  private visible=0
  private particles:Element[]=[]
  step(race:Race,lane:Lane,landed:boolean) {
    const m=race.memory,rolling=m[0x4a+lane]>0 && m[0x42+lane]===7
    if(landed || rolling && !this.rolling) {
      this.bursts.push({tick:race.ticks,points:[],landing:landed})
      if(this.bursts.length>3) this.bursts.shift()
    }
    const last=this.bursts.at(-1)
    if(last && race.ticks-last.tick<(last.landing?4:10) && m[0x42+lane]===7)
      last.points.push({x:275+5*(8*m[0x40+lane]+m[0x54+lane]),y:338-5*m[0x48+lane]})
    this.rolling=rolling || m[0x42+lane]===8
    while(this.bursts.length && race.ticks-this.bursts[0].tick>30) this.bursts.shift()
  }
  draw(group:Element,tick:number,scroll:number,snow:boolean,reduced:boolean) {
    let count=0
    if(!reduced) for(const b of this.bursts) {
      const age=tick-b.tick
      for(let i=0;i<24;i++) {
        const delay=i%(b.landing?4:10),point=b.points[delay]
        if(!point) continue
        const t=age-delay
        const seed=(i*17+b.tick)%23
        const life=12+seed%9
        if(t<0 || t>=life) continue
        const k=t/life,puff=i%4===0
        // Later grains leave the advancing tyre instead of the initial contact.
        const x=(point.x-5*scroll+15360)%10240-5120-t*(1.7+seed%6*.85)
        const y=point.y-(b.landing?1.2:1)*(2.2+i%7*.8)*t*(puff?1-k*.63:1-k)
        const r=puff?5+t*.91:1.6+i%3
        const fill=snow?(i%3?'#fff':'#9edbff'):i%3?'#ffcd83':'#8c4a26'
        const opacity=(puff ? .58 : 1)*(1-k*k)
        if(!this.particles[count]) {
          const grain=document.createElementNS("http://www.w3.org/2000/svg","circle")
          grain.setAttribute("r","1")
          group.append(grain)
          this.particles.push(grain)
        }
        const grain=this.particles[count++]
        grain.setAttribute("transform",`translate(${x} ${y}) scale(${r*1.35} ${r})`)
        grain.setAttribute("fill",puff?"url(#powder)":fill)
        grain.setAttribute("opacity",String(opacity))
      }
    }
    for(let i=count;i<this.visible;i++) this.particles[i].setAttribute('opacity','0')
    this.visible=count
  }
}

export const powder=(snow:boolean)=>`<radialGradient id="powder">
  <stop stop-color="${snow?'white':'#ffc17b'}"/>
  <stop offset="1" stop-color="${snow?'#d4f4ff':'#e7b075'}" stop-opacity="0"/>
</radialGradient>`

export const lights=`<linearGradient id="beamFade" gradientUnits="userSpaceOnUse" x2="440">
  <stop stop-color="#fffad4" stop-opacity=".68"/>
  <stop offset=".48" stop-color="#ffdf91" stop-opacity=".28"/>
  <stop offset="1" stop-color="#ffe294" stop-opacity="0"/>
</linearGradient>
<radialGradient id="bulbGlow">
  <stop stop-color="#fff" /><stop offset=".22" stop-color="#fff8b6" stop-opacity=".85"/>
  <stop offset="1" stop-color="#ffc34c" stop-opacity="0"/>
</radialGradient>`

export function headlamp(group:Element,course:Course) {
  const heights=course.ids.flatMap(id=>columns[id].heights)
  group.innerHTML=`<path fill="url(#beamFade)"/><path fill="url(#beamFade)" opacity=".55"/>
    <path fill="none" stroke="#fff1a7" stroke-width="5" opacity=".8"/>`
  const [outside,inside,lit]=group.children
  // Track the shallowest visible slope. A crest hides the road behind it.
  return (scroll:number,y:number,angle:number,travel:number,on:boolean)=>{
    group.setAttribute('display',on?'inline':'none')
    if(!on) return
    const a=angle*Math.PI/180
    const x=280+70*Math.cos(a)+(37-travel)*Math.sin(a)
    y+=70*Math.sin(a)-(37-travel)*Math.cos(a)
    group.setAttribute('transform',`translate(${x} ${y})`)
    let horizon=Infinity,reflection='',drawing=false
    const bottom:string[]=[],core:string[]=[]
    const slope=(offset:number)=>Math.tan(a+offset*Math.PI/180)
    const top=slope(-4),low=slope(21),inner=slope(14),upper=slope(2)
    for(let d=5;d<=440;d+=5) {
      const ground=340-5*heights[Math.floor((scroll*5+x+d)/10)%1024]-y
      horizon=Math.min(horizon,ground/d)
      if(horizon<top) break
      const hit=ground<=d*Math.min(low,horizon)+3
      if(hit) reflection+=(drawing?'L':'M')+d+' '+ground
      drawing=hit
      bottom.push(d+' '+Math.min(d*low+4,d*horizon))
      if(horizon>=upper) core.push(d+' '+Math.min(d*inner+2,d*horizon))
    }
    const cone=(edge:string[],s:number)=>edge.length?`M0 -3L${edge.length*5} ${s*edge.length*5-3}L${edge.reverse().join(' ')}L0 3Z`:''
    outside.setAttribute('d',cone(bottom,top))
    inside.setAttribute('d',cone(core,upper))
    lit.setAttribute('d',reflection)
  }
}
