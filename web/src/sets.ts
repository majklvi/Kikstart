import { courses,type Course } from './race'
import type { Records } from './tournament'

export type CourseSet={tracks:Course[],records:Records}
export const initial={name:'SOUT-----',time:5000}
const alphabet=' ABCDEFGHIJKLMNOPQRSTUVWXYZ?0123456789+-.:;*<>=,'
const weather:Record<string,number>={DAY:4,NIGHT:14,SNOW:19}
export function fresh():CourseSet {
  return {tracks:structuredClone(courses),records:Object.fromEntries(courses.map(c=>[c.letter,{...initial}]))}
}
function check(condition:unknown,message='Invalid course set.'):asserts condition {
  if(!condition) throw Error(message)
}
function text(value:unknown,max:number) {
  return typeof value==='string' && value.length<=max && !/[\x00-\x1f]/.test(value)
}
function validate(set:CourseSet) {
  check(set && Array.isArray(set.tracks) && set.tracks.length===24 && set.records,'A set must contain 24 courses.')
  for(const [i,t] of set.tracks.entries()) {
    const letter=String.fromCharCode(i+65)
    check(t && t.letter===letter && text(t.title,18) && typeof t.weather==='string' &&
      Object.hasOwn(weather,t.weather),'Invalid data for course '+letter+'.')
    check(Array.isArray(t.ids) && t.ids.length===256 && t.ids[0]===48 && t.ids[1]===49 &&
      t.ids[2]===0 && t.ids[3]===0 && t.ids.every((v,n)=>Number.isInteger(v) &&
      v>=0 && v<=200 && (n<2 || (v!==48 && v!==49))),'Invalid start or column on course '+letter+'.')
    const r=set.records[letter]
    check(r && text(r.name,9) && Number.isInteger(r.time) && r.time>=0 && r.time<=9999,'Invalid record for course '+letter+'.')
  }
}
function crc(data:string) {
  let n=-1
  for(const b of new TextEncoder().encode(data)) {
    n^=b
    for(let i=0;i<8;i++) n=(n>>>1)^((n&1)?0xedb88320:0)
  }
  return ((~n)>>>0).toString(16).padStart(8,'0')
}
export function pack(set:CourseSet) {
  validate(set)
  return JSON.stringify({format:'Kikstart-II',version:1,set,crc32:crc(JSON.stringify(set))})
}
export function unpack(data:string):CourseSet {
  const file=JSON.parse(data)
  check(file?.format==='Kikstart-II' && file.version===1,'Unsupported format or version.')
  check(file.set && crc(JSON.stringify(file.set))===file.crc32,'Invalid checksum.')
  validate(file.set)
  return file.set
}

export function read64(data:Uint8Array):CourseSet {
  check(data.length===7168,'A C64 set must be 7,168 bytes.')
  check(data.subarray(7104).every(n=>!n),'Invalid C64 set trailer.')
  const set=fresh()
  for(let i=0;i<24;i++) {
    const track=set.tracks[i], row=data.subarray(6144+i*40,6184+i*40)
    check(row[0]===44 && row[1]===1+i && row[2]===45 && [3,5,24,34].every(n=>row[n]===0),'Invalid header for course '+track.letter+'.')
    const read=(offset:number,n:number)=>Array.from(row.subarray(offset,offset+n),v=>{
      check(v<alphabet.length,'Unknown C64 character.')
      return alphabet[v]
    }).join('').trimEnd()
    track.ids=Array.from(data.subarray(i*256,i*256+256))
    track.weather=Object.keys(weather).find(k=>weather[k]===row[4])??''
    track.title=read(6,18)
    const time=read(35,5)
    check(/^\d\d:\d\d$/.test(time),'Invalid time in C64 set.')
    set.records[track.letter]={name:read(25,9),time:Number(time.replace(':',''))}
  }
  validate(set)
  return set
}
export function write64(set:CourseSet) {
  validate(set)
  const data=new Uint8Array(7168)
  for(const [i,track] of set.tracks.entries()) {
    data.set(track.ids,256*i)
    const row=data.subarray(6144+i*40,6184+i*40)
    row.set([44,1+i,45,0,weather[track.weather]])
    function write(pos:number,s:string,max:number) {
      const plain=s.toUpperCase().normalize('NFD').replace(/\p{M}/gu,'')
      check(plain.length<=max,'Text is too long after C64 conversion.')
      for(const ch of plain) {
        const code=alphabet.indexOf(ch)
        check(code>=0,'Character “'+ch+'” cannot be saved in C64 format. Choose JSON.')
        row[pos++]=code
      }
    }
    write(6,track.title,18)
    const record=set.records[track.letter]
    write(25,record.name,9)
    const time=String(record.time).padStart(4,'0')
    write(35,time.slice(0,2)+':'+time.slice(2),5)
  }
  return data
}

export function parseFile(bytes:Uint8Array) {
  check(bytes.length<=131072,'File too large.')
  return bytes[0]===48 ? read64(bytes) : unpack(new TextDecoder().decode(bytes))
}
