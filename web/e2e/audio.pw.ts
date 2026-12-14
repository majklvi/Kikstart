import { test, expect, type Page } from '@playwright/test'
import { controlTime } from './time'
import type { Message } from '../src/processor'
import { readFileSync } from 'node:fs'

declare global {
  interface Window { levels:()=>number[], events:Message[] }
}

async function observe(page:Page) {
  await page.goto('/')
  const supported=await page.evaluate(()=>typeof AudioContext!=='undefined' && typeof AudioWorkletNode!=='undefined')
  if(page.context().browser()?.browserType().name()!=='webkit') expect(supported).toBe(true)
  test.skip(!supported,'Web Audio or AudioWorklet is absent in this browser binary')
  await page.addInitScript(()=>{
    const taps:AnalyserNode[]=[]
    window.events=[]
    const Node=window.AudioWorkletNode
    window.AudioWorkletNode=class extends Node {
      constructor(ctx:BaseAudioContext,name:string,options?:AudioWorkletNodeOptions) {
        super(ctx,name,options)
        const split=ctx.createChannelSplitter(2)
        this.connect(split)
        for(const lane of [0,1]) {
          const tap=ctx.createAnalyser()
          split.connect(tap,lane)
          taps.push(tap)
        }
        const post=this.port.postMessage.bind(this.port)
        this.port.postMessage=(msg:Message)=>{window.events.push(msg);post(msg)}
      }
    }
    window.levels=()=>taps.map(tap=>{
      const values=new Float32Array(tap.fftSize)
      tap.getFloatTimeDomainData(values)
      return tap.context.state==='running'?Math.max(...values.map(Math.abs)):0
    })
  })
}

for(const offline of [false,true]) test('menu, start, motors and mute '+(offline?'file':'HTTP'),async({page})=>{
  await observe(page)
  await page.goto(offline?new URL('../dist/Kikstart.html',import.meta.url).href:'/')
  const levels=()=>page.evaluate(()=>window.levels())
  expect(await levels()).toEqual([])
  await page.keyboard.press('Enter')
  const audible=()=>expect.poll(async()=>{const v=await levels();return v.length===2?Math.min(...v):0},{intervals:[50]}).toBeGreaterThan(.005)
  await audible()
  await page.locator('#single').click()
  await page.locator('#play').click()
  await expect.poll(()=>page.evaluate(()=>window.events.some(e=>e.type==='step' && e.frame.tick>=10))).toBe(true)
  await audible()
  await page.keyboard.press('q')
  await page.keyboard.down('ArrowRight')
  await expect.poll(()=>page.evaluate(()=>window.events.some(e=>e.type==='step' && e.frame.tick>=105))).toBe(true)
  await audible()
  await page.keyboard.press('m')
  await expect.poll(async()=>Math.max(...await levels())).toBeLessThan(.0001)
  await page.keyboard.press('m')
  await audible()
  await page.keyboard.press('p')
  await expect.poll(levels).toEqual([0,0])
  await expect(page.locator('#warning')).toBeEmpty()
})

test('mode changes preserve signal and fall, Q and independent mix',async({page})=>{
  await observe(page)
  await controlTime(page)
  await page.goto('/')
  const key=page.keyboard
  await key.press('Enter')
  await key.press('Enter')
  const tick=(n:number)=>page.evaluate(t=>window.paintAt(t?t+.1:0),n)
  await tick(0)
  await tick(48)
  await key.press('v')
  await key.press('q')
  await key.down('ArrowRight')
  await tick(98)
  await tick(360)
  await expect.poll(()=>page.evaluate(()=>window.events.some(e=>e.type==='step' && e.frame.tick===360))).toBe(true)
  await key.press('v')
  await key.press('p')
  await key.press('v')
  await page.locator('#levels').evaluate(el=>(el as HTMLButtonElement).click())
  await page.selectOption('#audioStyle','classic')
  await page.selectOption('#audioStyle','enhanced')
  await expect(page.locator('#mixer input[type=range]')).toHaveCount(2)
  await page.locator('#musicLevel').fill('37')
  await page.locator('#effectLevel').fill('61')
  await page.locator('#mixer button').evaluate(el=>(el as HTMLButtonElement).click())
  await key.press('p')
  await tick(900)
  await tick(920)
  const events=await page.evaluate(()=>window.events)
  expect(events.filter(e=>e.type==='start')).toHaveLength(1)
  const steps=events.flatMap(e=>e.type==='step'?[e.frame]:[])
  expect(steps.map(s=>s.tick)).toEqual(Array.from({length:380},(_,i)=>i+1))
  expect(steps[359].falls.some(f=>f>=0)).toBe(true)
  expect(steps.some(s=>s.contact.some(v=>v>0))).toBe(true)
  const switches=events.flatMap((e,i)=>e.type==='mix' && e.values.classic ?
    events.slice(0,i).filter(v=>v.type==='step').length:[])
  expect(switches).toContain(48)
  expect(switches).toContain(360)
  expect(events.filter(e=>e.type==='mix').at(-1)).toMatchObject({
    values:{classic:false,paused:true,music:.37,fx:.61},
  })
  await page.reload()
  expect(await page.locator('#pauseMusic').isChecked()).toBe(true)
  expect(await page.locator('#audioStyle').inputValue()).toBe('enhanced')
})

for(const style of ['classic','enhanced']) test('last notes ring out on results: '+style,async({page})=>{
  await observe(page)
  await controlTime(page)
  await page.addInitScript(style=>localStorage.setItem('kikstart:audio:1',JSON.stringify({style,fx:0})),style)
  await page.goto('/')
  await page.keyboard.press('Enter')
  await page.locator('#single').evaluate(el=>(el as HTMLButtonElement).click())
  await page.keyboard.press('Enter')
  await page.keyboard.down('ArrowRight')
  const tour=JSON.parse(readFileSync(new URL('../test/tour.json',import.meta.url),'utf8'))
  await page.evaluate(end=>{
    window.paintAt(0)
    window.paintAt(end+.1)
  },97+tour.A.steps+64)
  await expect(page.locator('#status')).toHaveText('Results')
  const peak=()=>page.evaluate(()=>Math.max(0,...window.levels()))
  await expect.poll(peak,{intervals:[25]}).toBeGreaterThan(.01)
  await page.waitForTimeout(300)
  expect(await peak()).toBeGreaterThan(.001)
  await expect.poll(peak,{timeout:6000}).toBeLessThan(.0001)
  await page.keyboard.press('Enter')
  await expect(page.locator('#play')).toHaveText('Pause')
  expect(await page.evaluate(()=>window.events.filter(e=>e.type==='finish').length)).toBe(1)
})

test('without Web Audio the game explains silence and still runs',async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(window,'AudioContext',{value:undefined,configurable:true}))
  await page.goto('/')
  await expect(page.locator('#warning')).toContainText('cannot play game audio')
  await expect(page.locator('#sound')).toBeDisabled()
  await page.keyboard.press('Enter')
  await page.click('#single')
  await page.click('#play')
  await expect(page.locator('.time').first()).not.toHaveText('00:00')
  await page.keyboard.press('p')
  await expect(page.locator('#status')).toHaveText('Pause')
})
