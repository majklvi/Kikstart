import snow from './generated/snow.svg?raw'
import night from './generated/night.svg?raw'
import fall from './generated/fall.svg?raw'
import { animation } from './animation'

// Reuse the study paths without sharing gradient and clipping IDs across themes.
function study(source:string,prefix:string,ids:string[]) {
  const svg=new DOMParser().parseFromString(source,'image/svg+xml')
  return ids.map(id=>svg.getElementById(id)!.outerHTML).join('')
    .replace(/(id="|href="#|url\(#)([\w-]+)/g,'$1'+prefix+'$2')
}

const snowScene=study(snow,'ice-',[
  'sky','daylight','peaks','drift','cirrus','glacierSky','alps','silhouette','icedPine','woodland',
  'stone','pool','spur','snowFace','shale','snowJump','wave','tyre','frame','bike','helmet',
])
const nightScene=study(night,'dark-',[
  'sky','moonlight','range','star','nightSky','hills','silhouette','woodland',
  'treetop','turf','rimLight','conifer','oak','soil','tyre','frame','rider',
])
const hazard=study(fall,'fire-',['warmHalo','flame','steelBowl','hazard','fall'])

export function themeDefs(weather:string) {
  return hazard+(weather==='SNOW'?snowScene:weather==='NIGHT'?nightScene:'')
}

export function backdrop(weather:string,lane:number) {
  const [sky,hills,trees]=weather==='SNOW'?['ice-glacierSky','ice-alps','ice-woodland']:
    weather==='NIGHT'?['dark-nightSky','dark-hills','dark-woodland']:['cloudscape','ridge','forest']
  return `<use href="#${sky}"/><use class="scenery" href="#${hills}" x="${-14*lane}"/><use class="scenery" href="#${trees}" x="${-46*lane}"/>`
}

// Animate the shared SVG definitions, so the two views see the same breeze.
// The canopy pivots near the trunk and the sun, moon and ridges stay fixed.
function breeze(host:HTMLElement) {
  const clouds=host.querySelector('#ice-cirrus') ?? host.querySelector('#cumulus')!
  const crowns: {group:Element, anchor:number}[]=[]
  for(const [id,skip,anchor] of [['fir',2,-28],['ice-icedPine',0,0],
    ['dark-conifer',0,160],['dark-oak',2,235]] as const) {
    const tree=host.querySelector('#'+id)
    if(!tree) continue
    const group=document.createElementNS('http://www.w3.org/2000/svg','g')
    group.classList.add('canopy')
    group.append(...Array.from(tree.children).slice(skip))
    tree.append(group)
    crowns.push({group,anchor})
  }
  let previous=-1
  return (ticks:number)=>{
    const t=document.body.classList.contains('simple')?0:ticks
    if(t===previous) return
    previous=t
    clouds.setAttribute('transform',`translate(${12*Math.sin(t*.0028)} 0)`)
    crowns.forEach(({group,anchor},i)=>{
      const wind=.52*Math.sin(t*.017+i*.7)+.16*Math.sin(t*.033+i)
      group.setAttribute('transform',`rotate(${t?wind:0} 0 ${anchor})`)
    })
  }
}

export function animate(host:HTMLElement) {
  const wind=breeze(host)
  const fire=host.querySelector('#fire-hazard')!
  const flames=Array.from(fire.children).filter((_,i)=>i===0 || i>=5 && i<=8)
  const waves=host.querySelectorAll('.wave')
  const springs=host.querySelectorAll('.spring')
  return (ticks:number)=>{
    wind(ticks)
    const {flame,water,compression}=animation(ticks)
    for(const shape of flames) shape.setAttribute('transform',`translate(0 260) scale(1 ${flame/32}) translate(0 -260)`)
    for(const wave of waves) wave.setAttribute('transform',`translate(0 ${4*Math.sin(water*Math.PI/4)})`)
    for(const spring of springs) spring.setAttribute('transform',`translate(0 ${compression*5})`)
  }
}
