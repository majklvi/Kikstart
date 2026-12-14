// Run sequentially against the standalone build, without a virtual clock.
import { chromium } from 'playwright'
import { mkdirSync,writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import assert from 'node:assert/strict'

const mode=process.argv[2]??'full'
assert(['full','simple','repeat'].includes(mode))
const single=process.argv[3]
if(single) assert(/^(1920|3840)-[AFH]$/.test(single))
const browser=await chromium.launch({channel:'chromium',args:['--enable-gpu']})
const folder=new URL('../measurements/'+mode+'/',import.meta.url)
mkdirSync(folder,{recursive:true})
try {
  const session=await browser.newBrowserCDPSession()
  const {gpu}=await session.send('SystemInfo.getInfo')
  const hardware={cpu:cpus()[0].model,chrome:browser.version(),renderer:gpu.auxAttributes.glRenderer,
    compositor:gpu.featureStatus.gpu_compositing,raster:gpu.featureStatus.rasterization}
  console.log(hardware)
  for(const width of [1920,3840]) for(const track of 'AFH') {
    if(single && single!==width+'-'+track) continue
    const height=width*9/16
    const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1})
    const errors=[]
    page.on('pageerror',err=>errors.push(err.message))
    await page.addInitScript(()=>{
      const Node=window.AudioWorkletNode
      window.AudioWorkletNode=class extends Node {
        constructor(...args) {
          super(...args)
          const tap=this.context.createAnalyser()
          this.connect(tap)
          const data=new Float32Array(tap.fftSize)
          window.audible=()=>{
            tap.getFloatTimeDomainData(data)
            return this.context.state==='running' && data.some(v=>Math.abs(v)>.001)
          }
          const send=this.port.postMessage.bind(this.port)
          this.port.postMessage=msg=>{
            send(msg)
            if(msg.type==='step') window.ride=msg.frame
          }
        }
      }
    })
    await page.goto(new URL('../dist/Kikstart.html',import.meta.url).href)
    await page.keyboard.press('Enter')
    await page.click('#players')
    const detail=page.locator('#detail')
    if(await detail.count() && (await detail.getAttribute('aria-pressed'))!==String(mode==='simple'))
      await detail.click()
    if(mode==='simple') assert.equal(await detail.getAttribute('aria-pressed'),'true')
    await page.click('#single')
    await page.selectOption('select.course',track)
    await page.keyboard.press('f')
    await page.waitForFunction(()=>!!document.fullscreenElement)
    await page.keyboard.press('Enter')
    await page.waitForFunction(()=>window.ride?.tick>=100)
    await page.waitForTimeout(5000)
    await page.keyboard.press('p')
    await page.evaluate(()=>document.querySelector('#leave').click())
    await page.keyboard.press('Enter')
    const result=await page.evaluate(()=>new Promise((resolve,reject)=>{
      const rect=document.querySelector('#drawing > svg').getBoundingClientRect()
      const ticks=[],times=[],wall=[],moving=[0,0],keys=['ArrowRight','KeyD'],held=[false,false]
      let sounds=0,previous=0
      const fail=setTimeout(()=>reject(Error('No complete sample')),70000)
      function frame(t) {
        const ride=window.ride
        if(ride && ride.tick<97) previous=ride.tick
        if(ride && ride.tick>=97 && previous>0) {
          if(document.hidden || !document.querySelector('#panel').hidden) return reject(Error('Ride interrupted'))
          const elapsed=ride.tick-97
          keys.forEach((code,i)=>{
            const gas=(elapsed+20*i)%100<50
            if(held[i]!==gas) window.dispatchEvent(new KeyboardEvent(gas?'keydown':'keyup',{code}))
            held[i]=gas
            if(ride.engines[i]) moving[i]++
          })
          times.push(t)
          wall.push(performance.now())
          ticks.push(ride.tick)
          if(times.length%60===1 && window.audible()) sounds++
          if(t-times[0]>=60000) {
            clearTimeout(fail)
            resolve({size:[rect.width,rect.height],dpr:devicePixelRatio,moving,sounds,ticks,times,wall})
            return
          }
        }
        requestAnimationFrame(frame)
      }
      requestAnimationFrame(frame)
    }),undefined)
    assert.deepEqual(errors,[])
    assert.deepEqual(result.size,[width,height])
    assert(result.sounds>0 && result.moving.every(n=>n>0))
    const {times,ticks,wall,...stats}=result
    function intervals(a) {return a.slice(1).map((v,i)=>Math.round((v-a[i])*1000))}
    const frameUs=intervals(times),wallUs=intervals(wall)
    const sorted=frameUs.slice().sort((a,b)=>a-b)
    const n=sorted.length
    const summary={track,mode,...stats,samples:n,ticks:ticks.at(-1)-ticks[0],ms:Math.round(times.at(-1)-times[0]),
      within20:sorted.filter(v=>v<=20000).length,p95:sorted[Math.ceil(n*.95)-1]/1000,max:sorted.at(-1)/1000}
    console.log(summary)
    writeFileSync(new URL(width+'-'+track+'.json',folder),JSON.stringify({hardware,summary,frameUs,wallUs})+'\n')
    await page.close()
  }
} finally {await browser.close()}
