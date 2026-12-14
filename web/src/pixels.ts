import { phase } from './animation'
import art from './generated/art.json'
import { columns, courses, type Course, type Race } from './race'

const palette = [
  '000000','ffffff','814738','84bdcc','8e3c97','67ab62','4436a9','d0de6b',
  '8e5029','5b4e00','bb776d','575757','868686','a6e9a0','8274e8','aeaeae',
].map(hex => parseInt('ff'+hex.slice(4)+hex.slice(2,4)+hex.slice(0,2),16))

export function glyphs(course: Course) {
  const map = Uint8Array.from({length:1536},(_,i)=>columns[course.ids[i%256]].glyphs[i>>8])
  for (const [i,code] of art.decor[courses.findIndex(c=>c.letter===course.letter && c.weather===course.weather && c.ids.every((id,i)=>id===course.ids[i]))] ?? []) map[i]=code
  return map
}

export class Pixels {
  private chars=Uint8Array.from(art.terrain)
  private ctx: CanvasRenderingContext2D
  private image: ImageData
  private buffer: Uint32Array
  private map: Uint8Array
  constructor(canvas:HTMLCanvasElement, course:Course,preview=false) {
    canvas.width=304
    canvas.height=preview?68:200
    this.ctx=canvas.getContext('2d',{alpha:false})!
    this.image=this.ctx.createImageData(304,canvas.height)
    this.buffer=new Uint32Array(this.image.data.buffer)
    this.map=glyphs(course)
  }

  private tile(x:number,y:number,code:number,attr:number,chars:ArrayLike<number>,colors:number[]) {
    for(let row=0;row<8;row++) {
      const bits=chars[8*code+row]
      for(let dx=0;dx<8;dx++) {
        if(x+dx<0 || x+dx>=304) continue
        const v=attr&8 ? (bits>>(6-(dx&6)))&3 : ((bits>>(7-dx))&1)*3
        this.buffer[(row+y)*304+x+dx]=palette[v===3 ? attr&7 : colors[v]]
      }
    }
  }

  private sprite(x:number,y:number,p:number,theme:number[]) {
    const paint=p>=202 && p<220 && p%2
    const color=p>=229 && p<=237 ? theme[7] : p<202 || (p>=220 && p<=228) ? theme[3] : theme[6]
    const chars=p<192 ? art.extra : art.sprites
    const start=(p-(p<192?125:192))*64
    for(let row=0;row<21;row++) for(let dx=0;dx<24;dx++) {
      if(x+dx<0 || x+dx>=304) continue
      const bits=chars[start+row*3+(dx>>3)]
      const v=paint ? bits>>(6-(dx&6))&3 : bits>>(7-(dx&7))&1
      if(paint ? v>=2 : v) this.buffer[(y+row)*304+x+dx]=palette[paint ? theme[v+2] : color]
    }
  }

  private terrain(scroll:number,base:number,index:number,theme:number[]) {
    for(let x=-(scroll&7),i=scroll>>3;x<304;x+=8,i++) {
      for(let row=0;row<6;row++) {
        const code=this.map[row*256+(i&255)]
        const color=index===0 ? art.colors[code] : index===8 ? art.weather[code]>>4 : art.weather[code]&15
        this.tile(x,base+8*row,code,color,this.chars,theme)
      }
    }
  }

  private prepare(weather:string,ticks:number) {
    const index=weather==='SNOW'?8:weather==='NIGHT'?16:0
    const theme=art.theme.slice(index,index+8)
    const chars=this.chars
    const {fire,spring,water}=phase(ticks)
    for(const n of [spring,8+water,16+fire]) {
      const frame=art.frames[n]
      chars.set(frame.bytes,frame.offset)
    }
    this.buffer.fill(palette[theme[0]])
    return {theme,index}
  }

  preview(left:number,weather:string) {
    const {index,theme}=this.prepare(weather,27)
    this.terrain(left*8,20,index,theme)
    this.ctx.putImageData(this.image,0,0)
  }

  draw(race:Race) {
    const {index,theme}=this.prepare(race.course.weather,race.ticks)
    for(const lane of [0,1] as const) {
      const rider=race.rider(lane), base=lane*104
      const hud=art.hud.slice(0,160)
      const {splits,total}=race.panel(lane)
      function stamp(i:number,time:number) {
        const digits=String(time).padStart(4,'0').split('').map(v=>28+Number(v))
        for(const [j,offset] of [0,1,3,4].entries()) hud[i+offset]=digits[j]
      }
      splits.forEach((v,j)=>stamp(49+6*j,v))
      stamp(94,rider.time)
      hud[112]=28+Math.floor(total/10000)
      stamp(113,total%10000)
      for(let i=0;i<160;i++) {
        const attr=i>=42 && i<48 ? art.hud[i+118] : hud[i]>=240 ? 9 : 1
        this.tile((i%40)*8-7,base+8*Math.floor(i/40),hud[i],attr,art.font,[theme[0],11,0])
      }
      this.terrain(rider.scroll,base+48,index,theme)
      this.sprite(race.memory[0x21d8+rider.needle]-31,base+8,229+rider.needle,theme)
      for(const layer of rider.layers) this.sprite(layer.x-7,base+layer.y,layer.pointer,theme)
    }
    this.buffer.fill(palette[0],304*96,304*104)
    this.ctx.putImageData(this.image,0,0)
  }
}
