import './editor.css'
import { Draft,slot,templates } from './draft'
import { pack,parseFile,unpack,write64,type CourseSet } from './sets'
import { columns,type Course } from './race'
import { VectorView } from './vector'
import { Pixels } from './pixels'

const el=(id:string)=>document.getElementById(id)!
const select=(id:string)=>el(id) as HTMLSelectElement
const field=el('name') as HTMLInputElement
const preview=el('preview'), map=el('map'), workshop=el('workshop')

export class Editor {
  draft=new Draft()
  private current?:Course
  private vector!:VectorView
  private pixels!:Pixels
  private restored=false
  private revision=0
  private failed=false
  constructor(private drawing:HTMLElement,private canvas:HTMLCanvasElement) {
    const d=this.draft
    for(const c of d.set.tracks) select('track').add(new Option('Course '+c.letter))
    for(const t of templates)
      select('tool').add(new Option(t.key+t.variant+' · '+t.name+' ('+t.ids.length+')',t.key+t.variant))
    for(const id of ['stamp','insert','delete'] as const) el(id).onclick=()=>this.act(()=>d.edit(id))
    el('blank').onclick=()=>this.act(()=>d.blank())
    el('undo').onclick=()=>this.act(()=>d.undo())
    el('prev').onclick=()=>this.move(d.cursor-1)
    el('next').onclick=()=>this.move(d.cursor+1)
    select('track').onchange=()=>this.act(()=>{d.index=select('track').selectedIndex})
    select('tool').onchange=()=>this.act(()=>{d.tool=select('tool').selectedIndex})
    select('weather').onchange=()=>this.act(()=>d.change({weather:select('weather').value}))
    field.oninput=()=>this.act(()=>d.change({title:field.value}))
    const point=(e:PointerEvent,node:Element)=>{
      const rect=node.getBoundingClientRect()
      return (e.clientX-rect.left)/rect.width
    }
    preview.onpointerdown=e=>this.move(d.left+38*point(e,preview))
    map.onpointerdown=e=>{
      map.setPointerCapture(e.pointerId)
      this.move(256*point(e,map))
    }
    map.onpointermove=e=>{if(map.hasPointerCapture(e.pointerId)) this.move(256*point(e,map))}
    for(const id of ['bin','json'] as const) el(id).onclick=()=>this.download(id)
    const file=el('file') as HTMLInputElement
    el('import').onclick=()=>file.click()
    file.onchange=async()=>{
      const f=file.files?.[0],revision=this.revision
      file.value=''
      if(!f) return
      try {
        if(f.size>131072) throw Error('File too large.')
        this.replace(parseFile(new Uint8Array(await f.arrayBuffer())),revision)
      } catch(error) {this.note(String(error))}
    }
    el('save').onclick=()=>this.snapshot(true)
    el('load').onclick=()=>this.snapshot(false)
  }
  open() {
    workshop.hidden=false
    preview.prepend(this.drawing,this.canvas)
    this.current=undefined
    this.note('Select a column in the preview or course profile.')
    if(!this.restored) {
      this.restored=true
      try {this.draft.restore()} catch {this.note('Could not restore the draft. Load a backup.')}
    }
    this.render()
  }
  close() {
    this.revision++
    workshop.hidden=true
    workshop.after(this.drawing,this.canvas)
  }
  save() {
    try {this.draft.save();this.failed=false} catch {this.failed=true}
    el('error').textContent=this.failed?'Save failed. Export a JSON backup.':''
    return !this.failed
  }
  private note(message:string) {el('note').textContent=message}
  private act(change:()=>void) {
    try {change()} catch(error) {this.note(String(error));return}
    this.revision++
    this.note(this.save()?'Draft changes are saved automatically.':'Draft held in memory only.')
    this.render()
  }
  private move(x:number) {this.act(()=>this.draft.move(x))}
  private replace(set:CourseSet,revision:number) {
    if(this.revision!==revision) throw Error('Draft changed. Try loading again.')
    this.act(()=>this.draft.replace(set))
    this.note('Loaded 24 courses. Select Undo to restore the previous set.')
  }
  private async snapshot(save:boolean) {
    const i=select('slot').selectedIndex,revision=this.revision
    try {
      const previous=await slot(i)
      if(!save) {
        if(!previous) return this.note('This slot is empty.')
        return this.replace(unpack(previous),revision)
      }
      if(this.revision!==revision) return this.note('Draft changed. Try saving again.')
      if(previous && !confirm('Overwrite the set in slot '+(i+1)+'?')) return
      await slot(i,pack(this.draft.set))
      this.note('Set saved in slot '+(i+1)+'.')
    } catch {this.note('Local backup failed. Export your draft as JSON.')}
  }
  private download(format:'json'|'bin') {
    try {
      const data=format==='bin'?write64(this.draft.set):pack(this.draft.set)
      const link=document.createElement('a')
      link.download='Kikstart.'+format
      link.href=URL.createObjectURL(new Blob([data]))
      link.click()
      setTimeout(()=>URL.revokeObjectURL(link.href),30000)
      this.note(format==='bin'?'C64 set · 7,168 bytes · accents removed':'Web set · JSON v1')
    } catch(error) {this.note(String(error))}
  }
  private render() {
    const d=this.draft
    if(this.current!==d.track) {
      this.current=d.track
      if(field.value!==d.track.title) field.value=d.track.title
      select('track').selectedIndex=d.index
      select('weather').value=d.track.weather
      this.vector=new VectorView(this.drawing,d.track)
      this.pixels=new Pixels(this.canvas,d.track,true)
      const heights=d.track.ids.flatMap(n=>columns[n].heights)
      map.querySelector('path')!.setAttribute('d','M0 80L'+heights.map((v,i)=>2*i+' '+(75-v)).join(' ')+'V80Z')
    }
    select('tool').selectedIndex=d.tool
    this.vector.preview(d.left)
    this.pixels.preview(d.left,d.track.weather)
    map.querySelector('rect')!.setAttribute('x',String(d.left*8))
    el('pin').setAttribute('x',String(d.cursor*8))
    el('cursor').style.left=el('stampArea').style.left=(d.cursor-d.left)*100/38+'%'
    el('stampArea').style.width=templates[d.tool].ids.length*100/38+'%'
    el('position').textContent=d.cursor+' · ID '+d.track.ids[d.cursor]
    el('undo').toggleAttribute('disabled',!d.canUndo)
  }
  key(e:KeyboardEvent) {
    if((e.ctrlKey||e.metaKey) && e.code==='KeyZ') el('undo').click()
    else if(e.ctrlKey||e.metaKey||e.altKey) return false
    else if(e.code==='Home') this.move(0)
    else if(e.code==='End') this.move(255)
    else if(e.code==='ArrowLeft') this.move(this.draft.cursor-1)
    else if(e.code==='ArrowRight') this.move(this.draft.cursor+1)
    else if(e.code==='Space') el('stamp').click()
    else if(e.code==='Insert') el('insert').click()
    else if(e.code==='Delete') el('delete').click()
    else return false
    return true
  }
}
