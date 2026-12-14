import { test,expect,type Page } from '@playwright/test'
import { controlTime } from './time'

async function open(page:Page) {
  await controlTime(page)
  await page.goto('/')
  await page.keyboard.press('Enter')
}
async function press(page:Page,id:string) {
  await page.locator('#'+id).evaluate(button=>(button as HTMLButtonElement).click())
}
const advance=(page:Page,n:number)=>page.evaluate(n=>window.paintAt(n?n+.1:0),n)

test('title and menu',async({page},info)=>{
  await page.goto('/')
  await page.screenshot({path:info.outputPath('title.png')})
  await page.locator('#title').click()
  await page.screenshot({path:info.outputPath('menu.png')})
  await page.locator('#retro').click()
  await page.screenshot({path:info.outputPath('classic.png')})
  await page.keyboard.press('z')
  expect(await page.locator('#legs select').evaluateAll(nodes=>nodes.map(el=>(el as HTMLSelectElement).value))).toEqual(Array(5).fill('?'))
  await page.locator('#vector').click()
  await page.locator('#players').click()
  await expect(page.locator('#two')).toHaveText('PLAYER 2')
  await page.locator('#names').click()
  await page.locator('#details input').last().fill('LADA')
  await page.locator('#close').click()
  await expect(page.locator('#two')).toHaveText('LADA')
  await page.locator('#settings').click()
  await page.locator('[data-key="0"]').click()
  await page.keyboard.press('d')
  await expect(page.locator('#details small').first()).toContainText('Key already')
  await page.keyboard.press('l')
  await page.keyboard.down('l')
  await page.keyboard.down('w')
  await expect(page.locator('.held')).toHaveCount(2)
  await page.keyboard.up('l')
  await page.keyboard.up('w')
  await page.locator('#close').click()
  await page.reload()
  await page.keyboard.press('Enter')
  await expect(page.locator('#two')).toHaveText('LADA')
  await page.locator('#settings').click()
  await expect(page.locator('[data-key="0"]')).toHaveText('L')
})

test('A–F–H–F–X twice with reload',async({page})=>{
  await open(page)
  for(let run=0;run<2;run++) {
    if(run) {
      await page.reload()
      await page.keyboard.press('Enter')
    }
    for(const letter of 'afhfx') await page.keyboard.press(letter)
    for(const [leg,times] of ['69:94  ·  Computer  36:96','136:22  ·  Computer  75:04','199:20  ·  Computer  129:20','267:32  ·  Computer  167:28','334:28  ·  Computer  216:76'].entries()) {
      await page.keyboard.press('Enter')
      expect(await page.locator('select.course').inputValue()).toBe('AFHFX'[leg])
      await page.keyboard.down('ArrowRight')
      await advance(page,0)
      await advance(page,4000)
      await page.keyboard.up('ArrowRight')
      expect(await page.locator('#panel p').textContent()).toContain(times)
      if(!run) await page.keyboard.press('v')
    }
    expect(await page.locator('#again').textContent()).toBe('Rematch')
    await press(page,'home')
    await press(page,'records')
    const row=page.locator('.scores div').first()
    expect(await row.textContent()).toContain('SOUT50:00')
    await press(page,'close')
  }
})

test('both humans tied on O, second rider holds persistent record',async({page})=>{
  await open(page)
  await press(page,'players')
  await press(page,'single')
  await page.selectOption('select.course','O')
  await page.keyboard.press('Enter')
  await page.keyboard.down('ArrowRight')
  await page.keyboard.down('d')
  await advance(page,0)
  await advance(page,5000)
  expect(await page.locator('#panel p').textContent()).toContain('42:52  ·  PLAYER 2  42:52')
  await page.reload()
  await page.keyboard.press('Enter')
  await press(page,'records')
  expect(await page.locator('.scores div').nth(14).textContent()).toContain('PLAYER 242:52')
})

test('two gamepads and loss during play',async({page})=>{
  await page.addInitScript(()=>{
    const devices=[0,1].map(index=>({index,id:'Pad '+index,connected:true,axes:[index===0?1:-1,0],buttons:[]}))
    Object.defineProperty(navigator,'getGamepads',{value:()=>devices})
  })
  await open(page)
  await press(page,'players')
  await press(page,'settings')
  await page.selectOption('[aria-label="Gamepad 1"]','0')
  await page.selectOption('[aria-label="Gamepad 2"]','1')
  await press(page,'close')
  await press(page,'go')
  await advance(page,0)
  await advance(page,117)
  const scrolls=await page.locator('.track').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('transform')))
  expect(scrolls[0]).not.toEqual(scrolls[1])
  await page.evaluate(()=>{
    const pads=navigator.getGamepads()
    const removed=pads.pop()!
    window.addEventListener('reconnect',()=>{pads.push({...removed,index:3})})
  })
  await advance(page,118)
  expect(await page.locator('#panel p').textContent()).toContain('Gamepad for player 2 disconnected')
  await press(page,'reassign')
  const second=page.locator('[aria-label="Gamepad 2"]')
  expect(await second.inputValue()).toBe('-1')
  await page.evaluate(()=>{
    window.dispatchEvent(new Event('reconnect'))
    window.dispatchEvent(new Event('gamepadconnected'))
  })
  await second.selectOption('3')
  expect(await second.inputValue()).toBe('3')
  expect(await page.locator('[aria-label="Gamepad 1"]').inputValue()).toBe('0')
  await press(page,'close')
  await press(page,'again')
  expect(await page.locator('#panel').isVisible()).toBe(false)
  await advance(page,120)
  await advance(page,130)
  await page.evaluate(()=>navigator.getGamepads().pop())
  await advance(page,131)
  await expect(page.locator('#panel p')).toContainText('Gamepad for player 2 disconnected')
})

test('reconnected pads reproduce independent keyboard inputs step by step',async({page})=>{
  await controlTime(page)
  await page.addInitScript(()=>{
    const pad=(index:number)=>({index,id:'Twin USB',connected:true,axes:[0,0],
      buttons:Array.from({length:16},()=>({pressed:false}))})
    const devices=[pad(0),pad(1),null,null]
    Object.defineProperty(navigator,'getGamepads',{value:()=>devices.slice()})
    window.addEventListener('removePad',()=>{
      const removed=devices[1]!
      removed.connected=false
      devices[1]=null
      window.dispatchEvent(Object.assign(new Event('gamepaddisconnected'),{gamepad:removed}))
    })
    window.addEventListener('restorePad',()=>{
      devices[3]=pad(3)
      window.dispatchEvent(Object.assign(new Event('gamepadconnected'),{gamepad:devices[3]}))
    })
  })
  const run=async(pads:boolean)=>{
    await page.goto('/')
    await page.keyboard.press('Enter')
    if(!pads) await press(page,'players')
    if(pads) {
      await press(page,'settings')
      await page.selectOption('[aria-label="Gamepad 1"]','0')
      await page.selectOption('[aria-label="Gamepad 2"]','1')
      await press(page,'close')
    }
    await press(page,'single')
    await press(page,'play')
    await advance(page,0)
    await advance(page,114)
    if(pads) {
      await page.evaluate(()=>window.dispatchEvent(new Event('removePad')))
      await expect(page.locator('#panel p')).toContainText('Gamepad for player 2 disconnected')
      await press(page,'reassign')
      await page.evaluate(()=>window.dispatchEvent(new Event('restorePad')))
      await page.selectOption('[aria-label="Gamepad 2"]','3')
      await press(page,'close')
    } else await page.keyboard.press('p')
    await press(page,'again')
    await advance(page,1000)
    return page.evaluate(usePads=>{
      const trace:string[][]=[]
      const keys=['ArrowRight','ArrowLeft','ArrowUp','Space','KeyD','KeyA','KeyW','KeyS']
      const buttons=[7,6,12,0,15,14,1,0]
      const active=keys.map(()=>false)
      for(let tick=115;tick<=340;tick++) {
        const input=[tick<260,tick>=260,tick>=230 && tick<240,tick>=197 && tick<201,
          tick<280,tick>=280,tick>=240 && tick<250,tick>=194 && tick<198]
        input.forEach((pressed,i)=>{
          if(pressed===active[i]) return
          if(usePads) {
            const button=navigator.getGamepads()[i<4?0:3]!.buttons[buttons[i]]
            Object.assign(button,{pressed})
          } else window.dispatchEvent(new KeyboardEvent(pressed?'keydown':'keyup',{code:keys[i]}))
          active[i]=pressed
        })
        window.paintAt(1000.1+tick-114)
        trace.push(Array.from(document.querySelectorAll('.motor,.track,.needle,.time'),el=>
          [el.getAttribute('transform'),el.getAttribute('data-state'),el.getAttribute('d'),el.textContent].join('|')))
      }
      return trace
    },pads)
  }
  const keyboard=await run(false)
  const pads=await run(true)
  expect(keyboard).toHaveLength(226)
  expect(keyboard[0]).toHaveLength(20)
  expect(keyboard.at(-1)).not.toEqual(keyboard[0])
  // At step 197 only the reconnected rider has jumped.
  expect(keyboard[197-115][9]).toContain('|7|')
  expect(keyboard[197-115][19]).toContain('|8|')
  for(const [i,row] of keyboard.entries()) expect(pads[i],'PAL '+(115+i)).toEqual(row)
})

test('99.99 limit and 99.98 total before and after reload',async({page})=>{
  await open(page)
  for(const letter of ['a','f']) {
    if(letter==='f') {
      await page.reload()
      await page.keyboard.press('Enter')
    }
    for(let i=0;i<5;i++) await page.keyboard.press(letter)
    await page.keyboard.press('Enter')
    await page.keyboard.down('ArrowRight')
    await advance(page,0)
    await advance(page,106)
    await page.keyboard.up('ArrowRight')
    await page.keyboard.down('ArrowLeft')
    await advance(page,116)
    await page.keyboard.down('ArrowUp')
    await advance(page,276)
    await page.keyboard.up('ArrowUp')
    await advance(page,5100)
    await page.keyboard.up('ArrowLeft')
    expect(await page.locator('#panel p').textContent()).toContain('99:98')
    expect(await page.locator('.time').first().textContent()).toBe('99:99')
    expect(await page.locator('.time').nth(6).textContent()).toBe('99:98')
  }
})

test('English credits, moving logo reflection and rotating web notes',async({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.addInitScript(()=>localStorage.setItem('kikstart:players:1',
    JSON.stringify({players:2,names:['SOUT','HRÁČ 2']})))
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('lang','en')
  await expect(page.locator('#title .shine')).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.locator('#two')).toHaveText('PLAYER 2')
  await expect(page.locator('#history')).toContainText('Shaun Southern')
  await expect(page.locator('#history')).toContainText('Web remake')
  const sample=(time:number)=>page.evaluate(t=>{
    for(const animation of document.getAnimations()) {
      animation.pause()
      animation.currentTime=t
    }
    const items=Array.from(document.querySelectorAll('#ticker span'))
    const visible=items.filter(item=>Number(getComputedStyle(item).opacity)>.9)
    return {
      line:visible.map(item=>item.textContent).join(''),
      reflection:getComputedStyle(document.querySelector('#menu .sweep')!).transform,
    }
  },time)
  const intro=await sample(1000)
  expect(intro.line).toContain('Welcome')
  expect((await sample(1800)).reflection).not.toBe(intro.reflection)
  for(const [index,text] of ['remake','TypeScript','6502','Web Audio','SVG'].entries())
    expect((await sample(6500+5500*index)).line).toContain(text)
  expect((await sample(34000)).line).toBe(intro.line)
})

test('reduced motion still sweeps the glint across both vector logos',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.goto('/')
  await expect(page.locator('h1')).toHaveText('kikstart II')
  for(const screen of ['title','menu']) {
    if(screen==='menu') await page.keyboard.press('Enter')
    const stripe=page.locator('#'+screen+' .sweep')
    const position=(ms:number)=>stripe.evaluate((g,t)=>{
      const animation=g.getAnimations()[0]
      animation.pause()
      animation.currentTime=t
      return new DOMMatrix(getComputedStyle(g).transform).m41
    },ms)
    const start=await position(1200)
    const middle=await position(2200)
    const end=await position(3100)
    expect(start).toBeLessThan(80)
    expect(middle).toBeGreaterThan(start+250)
    expect(end).toBeGreaterThan(middle+250)
    expect(await position(10200)).toBeCloseTo(start)
  }
  await page.locator('#retro').click()
  await expect(page.locator('#menu .shine')).toBeHidden()
})

test('each star glints as the bright stripe reaches it at both speeds',async({page})=>{
  for(const reducedMotion of ['no-preference','reduce'] as const) {
    await page.emulateMedia({reducedMotion})
    await page.goto('/')
    for(const screen of ['title','menu']) {
      if(screen==='menu') await page.keyboard.press('Enter')
      const samples=await page.locator('#'+screen+' .shine').evaluate(svg=>{
        const stripe=svg.querySelector<SVGGElement>('.sweep')!
        const stars=Array.from(svg.querySelectorAll<SVGGElement>('.sparkle'))
        const animations=svg.getAnimations({subtree:true})
        const cycle=Number(stripe.getAnimations()[0].effect!.getTiming().duration)
        const sample=(phase:number)=>{
          for(const a of animations) {a.pause();a.currentTime=phase*cycle}
          return stars.map(s=>Number(getComputedStyle(s).opacity))
        }
        return [.1212,.263,.358].map((phase,i)=>{
          const before=sample(phase-.04)
          const light=sample(phase)
          const star=stars[i].getCTM()!
          const point=new DOMPoint(star.e,star.f).matrixTransform(stripe.getCTM()!.inverse())
          return {before,light,offset:point.x-116*.52,after:sample(phase+.04)}
        })
      })
      expect(samples).toHaveLength(3)
      samples.forEach(({before,light,offset,after},i)=>{
        expect(before).toEqual([0,0,0])
        expect(after).toEqual([0,0,0])
        expect(light.map(v=>v>.98)).toEqual([i===0,i===1,i===2])
        expect(Math.abs(offset)).toBeLessThan(1)
      })
    }
  }
})

for(const reducedMotion of ['no-preference','reduce'] as const)
test('title rider blinks and breathes in a gentle breeze '+reducedMotion,async({page})=>{
  await page.emulateMedia({reducedMotion})
  await page.goto('/')
  const scene=page.locator('.title-scene')
  const sample=(ms:number)=>scene.evaluate((svg,t)=>{
    for(const animation of svg.getAnimations({subtree:true})) {
      animation.pause()
      animation.currentTime=t
    }
    const matrix=(name:string)=>new DOMMatrix(getComputedStyle(svg.querySelector(name)!).transform)
    return {
      lid:Number(getComputedStyle(svg.querySelector('.eyelid')!).opacity),
      eye:matrix('.blink').d,head:matrix('.head-breath').f,
      chest:matrix('.jacket-breath').d,wind:matrix('.title-branches').b,
      cloud:matrix('.title-clouds').e
    }
  },ms)
  const rest=await sample(0)
  expect(rest.eye).toBe(1)
  expect(rest.lid).toBe(0)
  const breath=await sample(1900)
  expect(breath.head).toBeLessThan(-1)
  expect(breath.chest).toBeGreaterThan(1.01)
  expect(breath.cloud).toBeGreaterThan(rest.cloud+1)
  expect(breath.wind).toBeGreaterThan(.005)
  expect(breath.wind).toBeLessThan(.012)
  const blink=await sample(2820)
  expect(blink.eye).toBeCloseTo(0)
  expect(blink.lid).toBeCloseTo(1)
  expect((await sample(3000)).eye).toBe(1)
  await page.locator('#retro').click()
  await expect(scene).toBeHidden()
  await expect(page.locator('#title img')).toBeVisible()
  await page.locator('#vector').click()
  await expect(scene).toBeVisible()
})
