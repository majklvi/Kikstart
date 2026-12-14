import notes from './generated/notes.json'

// Address relative to $D400 followed by one byte. Repeated gate writes matter.
export type Writes=number[]
export type Track='menu'|'start'|'race'
export const periods={menu:7168,start:97,race:2048}

export function init(track:Track):Writes {
  if(track==='start') return [5,10,12,10,19,10,6,0,13,0,20,0,23,0,24,15]
  if(track==='race') return [19,43,20,0,12,43,13,0,21,0,24,15,23,0]
  const clear:number[]=[]
  for(let i=24;i>=0;i--) clear.push(i,0)
  return [...clear,19,0,20,240,17,8,16,0,18,0,18,65,5,9,12,9,6,0,13,0,23,0,24,15]
}

export function menuTick(tick:number):Writes {
  const pos=(1021+Math.floor((tick-1)/7))&1023
  const voice=7*(pos&1)
  if(tick%7===1) return [voice+4,32]
  if(tick%7!==2) return []
  const note=notes.menu[64+pos], bass=note>>4, lead=note&15
  return [14,notes.menu[32+bass],15,notes.menu[48+bass],
    voice,notes.menu[lead],voice+1,notes.menu[16+lead],voice+4,33]
}

export function motor(speed:number,lane:number):Writes {
  const pitch=speed ? 1024+8*((speed+lane*8)&255) : 0
  return [1,pitch>>8,0,pitch&255,4,32,4,33]
}

export function startTick(tick:number):Writes {
  if(tick<1 || tick>periods.start) return []
  const slot=(tick-1)%3, v=slot*7
  const n=24+Math.floor((tick-1)/3)+[0,3,7][slot]
  return [...motor(0,0),v,notes.start[n],v+1,notes.start[64+n],v+4,32,v+4,33]
}

export function raceTick(tick:number):Writes {
  if(!tick || tick%8) return []
  const note=notes.race[(tick/8-1)&255], a=note&15, b=note>>4
  const out:Writes=[]
  if(a!==1) out.push(7,notes.pitch[32+a],8,notes.pitch[48+a],11,32,11,33)
  if(b!==1) out.push(14,notes.pitch[b],15,notes.pitch[16+b],18,32,19,43,20,0,18,33)
  return out
}

export type Ride={
  tick:number, parity:number, engines:number[], falls:number[], flames:number[], contact:number[]
}
export function effects(ride:Ride):Writes {
  const out:Writes=[]
  for(let i=0;i<2;i++) {
    const fall=ride.falls[i], fire=ride.flames[i]
    if(fall>=0) out.push(15,fall,14,0,19,9,20,0,18,16,18,17)
    if(fire) {
      const high=((((fire-32)*2+ride.parity)^15)*4+4)&255
      out.push(19,9,20,0,15,high,14,0,18,128,18,129)
    }
  }
  return out
}
