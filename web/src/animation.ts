import art from './generated/art.json'

// The animation order stores one copy operation per tick, leaving the other
// two objects unchanged. Look up all three on redraw, even after skipped frames.
const timeline=[{spring:4,water:0,fire:8}]
for(let tick=1;tick<=384;tick++) {
  const next={...timeline[tick-1]}, n=art.order[tick%192]
  if(n>=17) next.fire=n-17
  else if(n>=9) next.water=n-9
  else if(n) next.spring=n-1
  timeline.push(next)
}
// On the first lap RAM still contains the initial art until each first copy.
export function phase(ticks:number) {
  return timeline[ticks<=192?ticks:193+(ticks-193)%192]
}

export function animation(ticks:number) {
  const {spring,water,fire}=phase(ticks)
  const bits=art.frames[16+fire].bytes
  let row=0
  while(row<32) {
    const pos=(row>>3)*16+(row&7)
    if(bits[pos] || bits[pos+8]) break
    row++
  }
  return {flame:32-row,water,compression:art.frames[spring].bytes.slice(8,16).findIndex(Boolean)}
}
