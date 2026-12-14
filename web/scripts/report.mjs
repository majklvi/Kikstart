import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const mode=process.argv[2]??'full'
assert(['full','simple','repeat'].includes(mode))
const single=process.argv[3]
if(single) assert(/^(1920|3840)-[AFH]$/.test(single))
function stats(values) {
  assert(values.every(v=>Number.isSafeInteger(v) && v>=0))
  const n=values.length
  const sorted=values.slice().sort((a,b)=>a-b)
  const within=sorted.filter(v=>v<=20000).length
  return {percent:(100*within/n).toFixed(2),p95:sorted[Math.ceil(n*.95)-1]/1000,
    missed:n-within,max:sorted.at(-1)/1000,total:Math.round(values.reduce((a,b)=>a+b)/1000)}
}
for(const width of [1920,3840]) for(const track of 'AFH') {
  if(single && single!==width+'-'+track) continue
  const file=new URL('../measurements/'+mode+'/'+width+'-'+track+'.json',import.meta.url)
  const {hardware,summary:s,frameUs,wallUs}=JSON.parse(readFileSync(file,'utf8'))
  assert.equal(s.track,track)
  assert.equal(s.mode,mode)
  assert.deepEqual(s.size,[width,width*9/16])
  assert.equal(s.dpr,1)
  assert.equal(s.samples,frameUs.length)
  assert.equal(s.samples,wallUs.length)
  assert(s.moving.every(n=>n>0) && s.sounds>0)
  assert(s.ms>=60000 && Math.abs(s.ms*985248/19656000-s.ticks)<1.1)
  const frame=stats(frameUs),wall=stats(wallUs)
  assert.equal(frame.total,s.ms)
  assert.equal(frame.missed,s.samples-s.within20)
  assert.equal(frame.p95,s.p95)
  assert.equal(frame.max,s.max)
  console.log([hardware.chrome,width,track,s.ms,s.samples,s.ticks,frame.percent,frame.p95,
    wall.percent,wall.p95,wall.max,wall.missed].join(' | '))
  if(wall.missed>s.samples*.05 || frame.missed>s.samples*.05) process.exitCode=1
}
