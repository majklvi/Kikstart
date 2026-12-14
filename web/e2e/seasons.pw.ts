import { controlTime } from './time'
import { test, expect, type Page } from '@playwright/test'
import { readFileSync, writeFileSync } from 'node:fs'


test('all courses and foreground shapes',async({page},info)=>{
  const errors:string[]=[]
  page.on('pageerror',err=>errors.push(err.message))
  await page.goto('/')
  await page.keyboard.press('Enter')
  await page.locator('#single').evaluate(button=>(button as HTMLButtonElement).click())
  const select=page.locator('select.course')
  await expect(select.locator('option')).toHaveCount(24)
  for(const letter of 'ABCDEFGHIJKLMNOPQRSTUVWX') {
    await select.selectOption(letter)
    const groups=page.locator('[data-material]')
    const length=await groups.evaluateAll(nodes=>nodes.reduce((n,g)=>n+Number(g.getAttribute('data-length')),0))
    expect(length).toBe(256)
    const missing=await page.locator('#drawing use').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('href')||n.getAttribute('xlink:href')||'').filter(h=>!document.getElementById(h.slice(1))))
    expect(missing).toEqual([])
    if(['F','H'].includes(letter)) {
      const expected=letter==='F'?['translate(280 155) matrix(.875 -.4375 .4375 .875 0 0)','translate(280 35) matrix(.875 -.4375 .4375 .875 0 0)']:['translate(280 165)','translate(280 280)']
      expect(await page.locator('.motor').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('transform')))).toEqual(expected)
      await page.screenshot({path:info.outputPath(letter+'.png')})
      await page.keyboard.press('v')
      const data=await page.locator('canvas').evaluate(canvas=>(canvas as HTMLCanvasElement).toDataURL())
      writeFileSync(info.outputPath(letter+'64.png'),Buffer.from(data.split(',')[1],'base64'))
      await compare(page,letter)
      await page.keyboard.press('v')
    }
  }
  expect(errors).toEqual([])
})

// Hash the VICE crop before display scaling, except the lower instrument strip.
// VICE shows a partial timer update there on the F and H captures.
async function compare(page:Page,letter:string) {
  const hashes:Record<string,string>={
    F:'e3a6ddd9f5fb15325fb1c4d277c76d46d2c013e8c09664109946f5f85501d11b',
    H:'9906ed8e5fb4170f54944081637351e88712a5bf76a281ab917b865a0ebe029c',
    crash:'bc6f7c2a3432dec23cca38d1d63ee248c9212a7f4c9b6e77fc3fad397c01baef',
  }
  const hash=await page.locator('canvas').evaluate(async el=>{
    const ctx=(el as HTMLCanvasElement).getContext('2d')!
    const data=new Uint8Array(304*172*4)
    data.set(ctx.getImageData(0,0,304,104).data)
    data.set(ctx.getImageData(0,132,304,68).data,304*104*4)
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)))
  })
  expect(Buffer.from(hash).toString('hex')).toBe(hashes[letter])
}

test('night fall',async({page},info)=>{
  await controlTime(page)
  await page.goto('/')
  await page.keyboard.press('Enter')
  await page.locator('#single').evaluate(button=>(button as HTMLButtonElement).click())
  await page.selectOption('select.course','H')
  const tick=(n:number)=>page.evaluate(t=>window.paintAt(t+.1),n)
  await page.keyboard.press('Enter')
  await page.evaluate(()=>window.paintAt(0))
  await tick(35)
  await page.keyboard.down('ArrowRight')
  await tick(114)
  await page.keyboard.down('Space')
  await tick(118)
  await page.keyboard.up('Space')
  await tick(224)
  await page.screenshot({path:info.outputPath('fall.png')})
  expect(await page.locator('.fallen').first().getAttribute('transform')).toContain('translate(630 240)')
  expect(await page.locator('.motor').last().getAttribute('visibility')).toBe('hidden')
  await page.keyboard.press('v')
  const data=await page.locator('canvas').evaluate(canvas=>(canvas as HTMLCanvasElement).toDataURL())
  writeFileSync(info.outputPath('fall64.png'),Buffer.from(data.split(',')[1],'base64'))
  await compare(page,'crash')
})

test('full throttle A–X against DOS final times',async({page})=>{
  const reference=JSON.parse(readFileSync(new URL('../test/tour.json',import.meta.url),'utf8'))
  await controlTime(page)
  await page.goto('/')
  await page.keyboard.press('Enter')
  await page.locator('#single').evaluate(button=>(button as HTMLButtonElement).click())
  const errors:string[]=[]
  page.on('pageerror',err=>errors.push(err.message))
  for(const letter of Object.keys(reference)) {
    await page.selectOption('select.course',letter)
    await page.keyboard.press('Enter')
    await page.keyboard.down('ArrowRight')
    const {steps,final}=reference[letter]
    const end=97+steps+64
    await page.evaluate(end=>{
      window.paintAt(0)
      for(let n=100;n<end;n+=100) window.paintAt(n+.1)
      window.paintAt(end+.1)
    },end)
    const bytes=Buffer.from(final,'hex')
    const time=(p:number)=>[0,1,2,3,4].map(i=>i===2?':':bytes[p+i]-28).join('')
    expect(await page.locator('p').textContent(),letter).toContain(time(12)+'  ·  Computer  '+time(17))
    await page.keyboard.up('ArrowRight')
    await page.keyboard.press('v')
  }
  expect(errors).toEqual([])
})

test('E in grayscale',async({page},info)=>{
  await page.goto('/')
  await page.keyboard.press('Enter')
  await page.locator('#single').evaluate(button=>(button as HTMLButtonElement).click())
  await page.selectOption('select.course','E')
  await page.addStyleTag({content:'#drawing {filter:grayscale(1)}'})
  await page.locator('.track').evaluateAll(nodes=>{
    nodes[0].setAttribute('transform','translate(-4900 0)')
    nodes[1].setAttribute('transform','translate(-5460 0)')
  })
  await expect(page.locator('[data-material="T"] use')).toHaveCount(6)
  expect(await page.locator('[data-material="K"] path').count()).toBeGreaterThan(3)
  await page.screenshot({path:info.outputPath('wood-tyres.png')})
})

test('wind gently moves clouds and treetops only in the detailed view',async({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'})
  await controlTime(page)
  await page.goto('/')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await page.evaluate(()=>window.paintAt(0))
  const wind=()=>page.evaluate(()=>{
    const transform=(selector:string)=>document.querySelector<SVGGElement>(selector)!.transform.baseVal.getItem(0)
    return [transform('#cumulus').matrix.e,transform('#fir .canopy').angle]
  })
  expect(await wind()).toEqual([0,0])
  await page.evaluate(()=>window.paintAt(85.1))
  const [cloud,tree]=await wind()
  expect(cloud).toBeGreaterThan(0)
  expect(cloud).toBeLessThan(3)
  expect(tree).toBeGreaterThan(0)
  expect(tree).toBeLessThan(.7)
  await page.keyboard.press('b')
  await page.evaluate(()=>window.paintAt(90.1))
  expect(await wind()).toEqual([0,0])
})

test('course D shares one brick fill across adjoining ramps',async({page})=>{
  await page.goto('/')
  await page.keyboard.press('Enter')
  await page.locator('#single').evaluate(button=>(button as HTMLButtonElement).click())
  await page.selectOption('select.course','D')
  expect(await page.locator('#course [data-material="U"]').count()).toBeGreaterThan(2)
  // One continuous run of U/V slopes and a separate N wall further on.
  const fills=page.locator('#course path[fill="url(#brick)"]')
  await expect(fills).toHaveCount(2)
  const ramp=await fills.first().getAttribute('d')
  expect(ramp!.match(/H/g)).toHaveLength(8)
})
