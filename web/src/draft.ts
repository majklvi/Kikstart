import { fresh,initial,pack,unpack,type CourseSet } from './sets'
import type { Course } from './race'
import templates from './generated/templates.json'

export { templates }
export const key='kikstart:editor:1'
export class Draft {
  set=fresh()
  index=0
  cursor=16
  tool=0
  private history:{set:CourseSet,index:number,cursor:number}[]=[]
  get track() {return this.set.tracks[this.index]}
  get left() {return Math.max(0,Math.min(218,this.cursor-20))}
  get canUndo() {return !!this.history.length}
  move(pos:number) {
    if(Number.isFinite(pos)) this.cursor=Math.max(0,Math.min(255,Math.floor(pos)))
  }
  private remember() {
    this.history.push({set:this.set,index:this.index,cursor:this.cursor})
    if(this.history.length>64) this.history.shift()
  }
  undo() {
    const previous=this.history.pop()
    if(previous) Object.assign(this,previous)
  }
  replace(set:CourseSet) {
    this.remember()
    this.set=set
    this.index=0
    this.cursor=16
  }
  change(values:Partial<Pick<Course,'title'|'ids'|'weather'>>) {
    this.remember()
    const tracks=this.set.tracks.slice()
    tracks[this.index]={...this.track,...values}
    const records={...this.set.records}
    if(values.ids || values.weather) records[this.track.letter]={...initial}
    this.set={tracks,records}
  }
  blank() {
    this.change({title:'NEW COURSE',weather:'DAY',ids:[48,49,...Array(254).fill(0)]})
    this.cursor=4
  }
  // $8A62, $8A8F and $8AB5 intentionally use different limits.
  edit(op:'stamp'|'insert'|'delete') {
    const x=this.cursor,ids=this.track.ids.slice()
    if(x<(op==='insert'?2:4)) throw Error('The start is protected. Move the cursor right.')
    if(op==='stamp') {
      const part=templates[this.tool].ids
      if(x+part.length>256) throw Error('This obstacle extends past the end of the course.')
      ids.splice(x,part.length,...part)
      this.change({ids})
      this.move((x+part.length)%256)
    } else {
      if(x===255) throw Error('You cannot shift the last column.')
      if(op==='insert') {
        if(ids[255]) throw Error('The last column must be empty.')
        ids.pop()
        ids.splice(x,0,0)
      } else {
        ids.splice(x,1)
        ids.push(0)
      }
      this.change({ids})
    }
  }
  save() {
    const {index,cursor,tool}=this
    localStorage.setItem(key,JSON.stringify({index,cursor,tool,data:pack(this.set)}))
  }
  restore() {
    const saved=localStorage.getItem(key)
    if(!saved) return
    const {index,cursor,tool,data}=JSON.parse(saved)
    if(!Number.isInteger(index)||index<0||index>=24||!Number.isInteger(tool)||!templates[tool]||
      !Number.isInteger(cursor)||cursor<0||cursor>255) throw Error('Invalid draft position.')
    this.set=unpack(data)
    this.index=index
    this.cursor=cursor
    this.tool=tool
  }
}

// Explicit snapshots are independent of the synchronous recovery journal.
// Do not report success until the whole transaction has committed.
export function slot(index:number,value?:string):Promise<string> {
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('kikstart-sets',1)
    req.onupgradeneeded=()=>req.result.createObjectStore('sets')
    req.onerror=()=>reject(req.error)
    req.onblocked=()=>reject(Error('Another window is using the database.'))
    req.onsuccess=()=>{
      const db=req.result
      try {
        const tx=db.transaction('sets',value===undefined?'readonly':'readwrite')
        const store=tx.objectStore('sets')
        const data=value===undefined?store.get(index):store.put(value,index)
        tx.oncomplete=()=>resolve(value??data.result)
        tx.onabort=()=>reject(tx.error)
      } catch(error) {reject(error)}
      finally {db.close()}
    }
  })
}
