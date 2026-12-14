import art from './generated/art.json'
import { columns, type Course } from './race'
import { glyphs } from './pixels'

const ink='#152936'
function path(d:string,fill:string,stroke=ink,width=4) {
  return `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round"/>`
}

// World units are fifths of a C64 pixel. The strip wraps at column 256.
export function landscape(course:Course) {
  const map=glyphs(course), ids=course.ids
  const snow=course.weather==='SNOW', night=course.weather==='NIGHT'
  const soil=snow?'ice-shale':night?'dark-soil':'soil'
  let foundation=`<defs>
    <pattern id="brick" width="64" height="40" patternUnits="userSpaceOnUse">
      <rect width="64" height="40" fill="#723830"/>
      <path d="M0 1H62V17H0ZM0 21H30V37H0ZM33 21H64V37H33Z" fill="#cd6946"/>
      <path d="M0 2H62M0 22H30M33 22H64" stroke="#ffc28d" stroke-width="3"/>
    </pattern>
    <g id="rubber">
      <ellipse cx="40" cy="280" rx="38" ry="19" fill="#222935" stroke="#111927" stroke-width="4"/>
      <ellipse cx="40" cy="275" rx="21" ry="7" stroke="#a2aab9" stroke-width="3" fill="#080d18"/>
      <path d="M8 282l4 7m6-4 5 10m6-8 5 10m7-10 5 10m6-12 5 10m6-13 4 8" stroke="#79818b" stroke-width="4"/>
    </g>
  </defs>`

  // A single soil pattern in world coordinates crosses material boundaries.
  // Pits, ruts and water draw their own surface below the normal ground.
  const cutout=(i:number)=>['H','R','W'].includes(art.family[ids[i]])
  let ground=''
  for(let i=0;i<256;) {
    if(cutout(i)) { i++; continue }
    const start=i
    while(i<256 && !cutout(i)) i++
    ground+=`M${start*40-1} 300H${i*40+1}V346H${start*40-1}Z`
  }
  if(ground) foundation+=path(ground,'url(#'+soil+')','none')
  // Join neighbouring slopes into one silhouette before filling it. This
  // keeps brick courses aligned and avoids two antialiased edges at a peak.
  const fills:string[]=[]
  let scene=''
  let run=''
  for(let i=0;i<256;) {
    const id=ids[i], family=art.family[id], x=i*40
    let end=i+1
    while(end<256 && art.family[ids[end]]===family) end++
    if(['G','S','E','N','Q'].includes(family)) {
      let j=i+1
      while(j<end && columns[ids[j]].heights[0]===columns[id].heights[0]) j++
      end=j
    }
    const w=(end-i)*40
    const heights=ids.slice(i,end).flatMap(n=>columns[n].heights)
    const points=(offset:number)=>heights.map((v,k)=>(offset+10*k+5)+' '+(340-v*5)).join(' ')
    const top=340-5*heights[0]
    const profile=`M0 ${top} L${points(0)} H${w}`
    const surface=['U','V','N'].includes(family)?'UVN':['C','D'].includes(family)?'CD':''
    if(surface) {
      if(!run) run=`M${x} 300`
      run+=`L${x} ${top} `+points(x)+`H${x+w}`
      const next=end<256?art.family[ids[end]]:''
      if(!next || !surface.includes(next)) {
        const fill=surface==='UVN'?'url(#brick)':night?'#13203d':snow?'#395f91':'#773f25'
        fills.push(path(run+'V300Z',fill,'none'))
        run=''
      }
    }
    let shape=''
    // Fill each wall without an outline through the adjoining wall. Draw
    // just the exposed riser, plus a small overlap below the shared edge.
    const wall=(bottom:number,color:string)=>{
      const left=340-5*columns[ids[(i+255)&255]].heights[3]
      const right=340-5*columns[ids[end&255]].heights[0]
      const edge=(x:number,y:number)=>y>top?path(`M${x} ${top}V${Math.min(y,bottom)}`,'none'):''
      const overlap=art.family[ids[end&255]]===family?2:0
      return path(`M0 ${top}H${w}V${Math.max(top,right)}h${overlap}V${bottom}H0Z`,color,'none')+
        edge(0,left)+edge(w,right)
    }
    switch(family) {
      case 'X':
        for(let j=i;j<end;j++) {
          const px=(j-i)*40+40
          if(night && map[j]===58) shape+=`<use href="#dark-oak" x="${px+20}"/>`
          if(night && map[256+j]===48) shape+=`<use href="#dark-conifer" x="${px}" y="140"/>`
          if(snow && map[256+j]===48) shape+=`<use href="#ice-icedPine" transform="translate(${px} 300) scale(3)"/>`
          if(night || snow) continue
          if(map[256+j]===48) shape+=`<use href="#fir" transform="translate(${px} 300) scale(${j%3===0?1.02:0.94})"/>`
          if(j%3===1) shape+=`<use href="#grass" x="${px-20}" y="300"/>`
        }
        break
      case 'START':
        shape=path('M9 300V100H18V300Z','#edf4df')+
          '<rect x="14" y="100" width="66" height="44" fill="url(#checks)" stroke="#112335" stroke-width="3"/>'
        break
      case 'A': {
        const ramp=[1,2,6,7,12,13,17,18,19,20,21,22]
        const full=w===480 && ramp.every((v,k)=>ids[i+k]===v)
        if(snow && full) shape='<use href="#ice-snowJump" x="-35"/>'
        else if(snow && w===320 && ramp.slice(4).every((v,k)=>ids[i+k]===v)) shape='<svg width="320" height="340" overflow="hidden"><use href="#ice-snowJump" x="-195"/></svg>'
        else if(full) shape='<use href="#takeoff" x="-55"/>'
        else shape=path(profile+'V300H0Z','url(#clay)')
        break
      }
      case 'W':
        shape='<g class="wave">'+path('M0 313'+'q10 -7 20 0t20 0'.repeat(w/40)+'v36H0Z','url(#lake)','#bafbf0',4)
        for(let j=0;j<w;j+=80) shape+=path(`M${j} 324l52 -4 -20 6 -29 1Zm24 11 47 -5 -8 5Z`,'#8df3e4','none')
        shape+='</g>'
        break
      case 'G':
        shape=wall(346,night?'#161c47':snow?'#465885':'#81402d')+
          path(`M0 ${top+8}H${w}`,'none',night?'#609bea':snow?'#f0ffff':'#8dcc28',14)+
          path(`M0 ${top}H${w}`,'none',night?'#92dbff':snow?'white':'#ffff9e',4)
        for(let j=0;j<w;j+=65) {
          if(j+50<w) shape+=path(`M${j+6} ${top+24}l42 -4 -16 11 -14 -5 -8 6Z`,
            night?'#293569':snow?'#8ebdf0':'#b96535','none')
        }
        break
      case 'J':
        shape=path(profile+'V342H0Z','#334d5e')+path(profile,'none','#ffcb5b',9)
        for(let j=0;j<w;j+=40) shape+=path(`M${j} ${352-heights[j/10]*5}l37 28v8l-37 -28Z`,'#7794a1','none')
        break
      case 'F':
        for(let j=40;j<=w;j+=80) shape+=`<use href="#fire-hazard" x="${j}"/>`
        break
      case 'L':
        shape=path(`M0 180H${w}v34H0Z`,'#a85b32')+
          path(`M0 188H${w}M0 202H${w}`,'none','#f8be74')
        for(let j=12;j<w;j+=80) shape+=path(`M${j} 215v85h17v-85Z`,'#674030')
        break
      case 'K':
        for(let j=0;j<w;j+=160) shape+=path(`M${j} 220h160v80h-16v-60H${j+16}v60h-16Z`,'#bb6a38')+
          path(`M${j+16} 240l128 60M${j+16} 300l128 -60`,'none','#f1b266',9)
        break
      case 'M':
        shape=path(`M0 300H${w}V342H0Z`,'#653931')
        for(let j=0;j<w;j+=40) shape+=path(`M${j} 303h39l-15 9 -15 -3Z`,'#d98743','none')
        break
      case 'T':
        for(let j=0;j<w;j+=80) shape+=`<use href="#rubber" x="${j}"/>`
        break
      case 'Q':
        for(let j=0;j<w;j+=120) {
          shape+=path(`M${j+18} ${top+20}h84v${280-top}h-84Z`,'#314055')
          for(let y=top+20;y<290;y+=22) shape+=path(`M${j+14} ${y+19}l92 -17`,'none','#d2e7ef',9)
          shape+='<g class="spring">'+path(`M${j} ${top}h120v18h-120Z`,'#ffb928')+
            path(`M${j+16} ${top+17}l16 -16m22 16 16 -16m22 16 16 -16`,'none',ink,9)+'</g>'
        }
        break
      case 'E':
        for(let j=0;j<w;j+=80) for(let y=top;y<300;y+=40) {
          shape+=path(`M${j} ${y}h80v40h-80Z`,'#b3bfc4')+
            path(`M${j+10} ${y+10}h23v20h-23Zm37 0h23v20h-23Z`,'#445765')
        }
        break
      case 'I':
        for(let j=0;j<w;j+=200) shape+=path(`M${j+48} 300l16 -33h72l16 33M${j} 265h200`,'none','#513433',14)+
          path(`M${j} 264h200`,'none','#ffb46e',7)
        break
      case 'O':
        for(let j=0;j<w;j+=120) {
          shape+=path(`M${j+9} 180h102q14 60 0 120H${j+9}q-14 -60 0 -120Z`,'#d9512f')+
            path(`M${j+6} 201h108m-108 79h108`,'none',ink,13)+
            path(`M${j+13} 231h94v20h-94Z`,'#ffce44')
        }
        break
      case 'P':
        for(let j=0;j<w;j+=120) {
          shape+=path(`M${j} 140h120v160h-120Z`,'#e34739')
          for(let y=174;y<280;y+=36) for(let dx=12;dx<100;dx+=34)
            shape+=path(`M${j+dx} ${y}h28v29h-28Z`,'#9bdeed')
          shape+=path(`M${j+8} 148h104v19h-104Z`,'#fff6b8')
        }
        break
      case 'S':
        shape=wall(300,'#657484')+path(`M0 ${top+7}H${w}`,'none','#d3e2e8',10)
        break
      case 'N':
        shape=path(`M0 ${top}H${w}`,'none','#723830',3)
        break
      case 'U': case 'V':
        shape=path(profile,'none','#ffcf98',5)
        break
      case 'C': case 'D':
        shape=path(profile,'none',night?'#72bdfc':snow?'#eaffff':'#a3d92d',7)
        break
      case 'H':
        shape=path(profile+'V350H0Z','#37282d')+path(profile,'none','#ffd464',5)
        break
      case 'R':
        shape=path(profile+'V350H0Z','#825a39')+path(profile,'none','#c99c5a',6)
        break
      case 'B':
        shape=path(profile+'V346H0Z','url(#clay)')+path(profile,'none','#fff39b',5)
    }
    if(!shape && family!=='X') throw new Error('Unrecognized track element '+family)
    if('EFIKLOPQTW'.includes(family))
      shape='<svg width="'+w+'" height="340" overflow="hidden">'+shape+'</svg>'
    scene+=`<g data-material="${family}" data-column="${i}" data-length="${end-i}" transform="translate(${x} 0)">${shape}</g>`
    i=end
  }
  return foundation+fills.join('')+scene
}
