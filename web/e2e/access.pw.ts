import { test,expect,type Page } from '@playwright/test'
import { controlTime } from './time'

async function tabTo(page:Page,selector:string) {
  for(let i=0;i<48;i++) {
    await page.keyboard.press('Tab')
    if(await page.locator(selector+':focus').count()) return
  }
  throw Error('Unreachable by Tab '+selector)
}
test('keyboard navigation, high contrast focus and background preference',async({page},info)=>{
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.goto('/')
  const key=page.keyboard
  await expect(page.locator('#detail')).toHaveAttribute('aria-pressed','true')
  await key.press('Enter')
  await key.press('ArrowRight')
  await expect(page.locator('#records')).toBeFocused()
  await key.press('Enter')
  await expect(page.locator('.scores>div')).toHaveCount(24)
  await key.press('Escape')
  await tabTo(page,'#editor')
  expect(await page.locator('#editor').evaluate(el=>getComputedStyle(el).outlineStyle)).toBe('solid')
  await key.press('Enter')
  await tabTo(page,'#blank')
  await key.press('Enter')
  await key.press('Space')
  await expect(page.locator('#position')).toContainText('9 ·')
  await key.press('Enter')
  await key.press('p')
  await tabTo(page,'#leave')
  await key.press('Enter')
  await expect(page.locator('#position')).toContainText('9 ·')
  await key.press('Escape')
  await tabTo(page,'#single')
  await key.press('Enter')
  await expect(page.locator('.scenery').first()).toHaveCSS('display','none')
  await key.press('b')
  await expect(page.locator('#detail')).toHaveAttribute('aria-pressed','false')
  await page.reload()
  await expect(page.locator('#detail')).toHaveAttribute('aria-pressed','false')
  await key.press('Enter')
  await page.setViewportSize({width:800,height:600})
  await page.screenshot({path:info.outputPath('compact.png')})
  expect(await page.locator('#dashboard button').evaluateAll(nodes=>nodes.every(el=>el.scrollWidth<=el.clientWidth+1))).toBe(true)
})

async function start(page:Page,letter:string) {
  await controlTime(page)
  await page.goto('/')
  await page.keyboard.press('Enter')
  await page.locator('#single').evaluate(b=>(b as HTMLElement).click())
  await page.selectOption('select.course',letter)
  await page.keyboard.press('Enter')
  await page.evaluate(()=>window.paintAt(0))
}
test('visibility pause discards held key, repeats and elapsed time',async({page})=>{
  const run=async(hidden:boolean)=>{
    await start(page,'A')
    await page.keyboard.down('ArrowRight')
    await page.evaluate(()=>window.paintAt(130.1))
    const time=()=>page.locator('.time').first().textContent()
    if(hidden) {
      const paused=await time()
      await page.evaluate(()=>{
        for(const v of [true,false]) {
          Object.defineProperty(document,'hidden',{value:v,configurable:true})
          document.dispatchEvent(new Event('visibilitychange'))
        }
        window.paintAt(5000)
      })
      await expect(page.locator('#status')).toHaveText('Pause')
      await page.keyboard.press('p')
      await page.evaluate(()=>{
        window.dispatchEvent(new KeyboardEvent('keydown',{code:'ArrowRight',repeat:true}))
        window.paintAt(6000)
      })
      expect(await time()).toEqual(paused)
    } else await page.keyboard.up('ArrowRight')
    await page.evaluate(t=>window.paintAt(t),hidden?6070:200.1)
    await page.keyboard.up('ArrowRight')
    return page.locator('.motor,.track,.needle,.time').evaluateAll(nodes=>nodes.map(el=>el.outerHTML))
  }
  expect(await run(true)).toEqual(await run(false))
})

test('same sight distance, input response and gate on E across layouts',async({page},info)=>{
  const run=async(width:number,height:number,simple:boolean)=>{
    await page.setViewportSize({width,height})
    await start(page,'E')
    if((await page.locator('#detail').getAttribute('aria-pressed'))!==String(simple)) await page.keyboard.press('b')
    const result=await page.evaluate(()=>{
      const track=document.querySelector('.track')!
      const gate=Number(document.querySelector('[data-material="K"]')!.getAttribute('data-column'))*40
      const trace:string[]=[]
      let first=-1
      for(let tick=1;tick<=600;tick++) {
        if(tick===114) window.dispatchEvent(new KeyboardEvent('keydown',{code:'ArrowRight'}))
        window.paintAt(tick+.1)
        const x=Number(track.getAttribute('transform')!.split('(')[1].split(' ')[0])
        if(x+gate>=0 && x+gate<1520 && first<0) first=tick
        trace.push(x+' '+document.querySelector('.motor')!.getAttribute('transform')+' '+document.querySelector('.time')!.textContent)
      }
      return {first,trace}
    })
    expect(result.first).toBeGreaterThan(114)
    for(const node of await page.locator('.motor,.time:nth-last-child(-n+2)').all()) {
      const box=await node.boundingBox()
      expect(box && box.x>=0 && box.y>=0 && box.x+box.width<=width && box.y+box.height<=height).toBe(true)
    }
    if(width===2520) {
      await page.setViewportSize({width:1400,height:600})
      await expect(page.locator('.wings').first()).toBeVisible()
      await page.screenshot({path:info.outputPath('wide.png')})
    } else await expect(page.locator('.wings').first()).toBeHidden()
    return result
  }
  const ref=await run(1920,1080,false)
  expect(await run(2520,1080,true)).toEqual(ref)
  expect(await run(1024,768,false)).toEqual(ref)
})
