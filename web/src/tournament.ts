import { Race, courses, type Course, type Lane } from './race'

export type Players=1|2
export type Score={time:number,name:string}
export type Records=Record<string,Score>
export type Result=[number,number]

export function drawFive(random=Math.random) {
  return Array.from({length:5},()=>courses[Math.floor(random()*courses.length)])
}

export function recordsAfter(records:Records,key:string,times:Result,names:string[],players:Players) {
  let best=records[key] ?? {time:5000,name:'SOUT'}
  for(let i=0;i<players;i++) {
    if(times[i]<=best.time) best={time:times[i],name:names[i]}
  }
  return {...records,[key]:best}
}

export class Tournament {
  readonly results:Result[]=[]
  private phase:number
  constructor(readonly tracks:Course[],readonly players:Players,readonly hidden=false) {
    if(tracks.length!==1 && tracks.length!==5) throw Error('Expected one or five courses')
    // At the first active step $23 is 170 for the PAL series, 90 for single A.
    this.phase=tracks.length===5?73:249
  }
  get complete() {return this.results.length===this.tracks.length}
  start() {
    if(this.complete) throw Error('Series complete')
    const index=this.results.length
    const race=new Race(this.tracks[index],this.players,index+1)
    race.memory[0x23]=this.phase
    race.previous=this.results.slice()
    return race
  }
  finish(race:Race) {
    if(!race.finished || race.course!==this.tracks[this.results.length] ||
       race.previous.length!==this.results.length) throw Error('Unexpected result')
    this.results.push([race.time(0),race.time(1)])
    this.phase=race.memory[0x23]
  }
  total(lane:Lane) {
    return this.results.reduce((sum,row)=>sum+Math.min(row[lane],9998),0)
  }
}
