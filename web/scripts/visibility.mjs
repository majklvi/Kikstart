// Exercise real tab visibility. Chromium headless can leave both tabs visible.
import { spawn } from 'node:child_process'
import { mkdirSync,mkdtempSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createInterface } from 'node:readline'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
// The normal Playwright context forces focus even when another tab is selected.
// Use a fresh test profile and leave Chromium's own visibility policy intact.
const base=fileURLToPath(new URL('../test-results/',import.meta.url))
mkdirSync(base,{recursive:true})
const profile=mkdtempSync(base+'visibility-')
const child=spawn(chromium.executablePath(),['--user-data-dir='+profile,'--remote-debugging-port=0',
  '--no-first-run','--no-default-browser-check','--mute-audio','about:blank'],{stdio:['ignore','ignore','pipe']})
let browser
try {
  for await (const line of createInterface({input:child.stderr})) {
    const url=line.match(/DevTools listening on (ws:\/\/127\.0\.0\.1:\d+\/.*)/)
    if(url) {
      browser=await chromium.connectOverCDP(url[1],{noDefaults:true})
      break
    }
  }
  assert(browser)
  const [context]=browser.contexts()
  const [page]=context.pages()
  await page.addInitScript(()=>{
    window.changes=[]
    document.addEventListener('visibilitychange',()=>window.changes.push(document.visibilityState))
    const Node=window.AudioWorkletNode
    window.AudioWorkletNode=class extends Node {
      constructor(...args) {
        super(...args)
        window.audio=this.context
        const send=this.port.postMessage.bind(this.port)
        this.port.postMessage=msg=>{
          if(msg.type==='step') window.tick=msg.frame.tick
          send(msg)
        }
      }
    }
  })
  await page.goto(new URL('../dist/Kikstart.html',import.meta.url).href)
  await page.keyboard.press('Enter')
  await page.click('#single')
  await page.click('#play')
  await page.keyboard.down('ArrowRight')
  await page.waitForFunction(()=>window.tick>=110)
  const other=await context.newPage()
  await other.bringToFront()
  const state=()=>page.evaluate(()=>({hidden:document.hidden,changes:window.changes,tick:window.tick,
    sound:window.audio.state,paused:!document.querySelector('#panel').hidden}))
  await page.waitForTimeout(500)
  const hidden=await state()
  console.log(hidden)
  assert(hidden.hidden && hidden.paused && hidden.sound==='suspended')
  await page.waitForTimeout(2000)
  await page.bringToFront()
  await page.waitForTimeout(250)
  const visible=await state()
  console.log(visible)
  assert(!visible.hidden && visible.paused && visible.sound==='suspended')
  assert.equal(visible.tick,hidden.tick)
  await page.keyboard.press('p')
  await page.waitForFunction(n=>n<=window.tick && window.audio.state==='running'
    ,hidden.tick+1,{timeout:3000})
  const active=await state()
  console.log(active)
  assert(!active.paused && active.tick-hidden.tick<50)
} finally {
  if(browser) await browser.newBrowserCDPSession().then(c=>c.send('Browser.close')).catch(()=>{})
  if(child.exitCode===null) child.kill()
}
