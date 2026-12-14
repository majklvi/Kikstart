import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { test, expect } from '@playwright/test'

test('first jump',async({page},info)=>{
  page.on('pageerror',e=>{throw e})
  await page.goto('/')
  await page.keyboard.press('Enter')
  await page.locator('#single').evaluate(button=>(button as HTMLButtonElement).click())
  await page.screenshot({path:info.outputPath('day.png')})
  await page.keyboard.press('v')
  const data=await page.locator('canvas').evaluate(canvas=>(canvas as HTMLCanvasElement).toDataURL())
  writeFileSync(info.outputPath('retro.png'),Buffer.from(data.split(',')[1],'base64'))
  await expect(page.locator('canvas')).toBeVisible()
  // RGBA of analysis/vice/jump.png cropped to (39,35) + 304 x 200.
  const bytes=await page.locator('canvas').evaluate(canvas=>Array.from((canvas as HTMLCanvasElement).getContext('2d')!.getImageData(0,0,304,200).data))
  expect(createHash('sha256').update(Buffer.from(bytes)).digest('hex')).toBe(
    'afea52d0bc96e6c6a97b9f394767580a438d123c2f8f899f54f43bef18b5b73d')

})

test('standalone file starts without a web server',async({page})=>{
  await page.goto(new URL('../dist/Kikstart.html',import.meta.url).href)
  await page.keyboard.press('Enter')
  await page.locator('#single').evaluate(button=>(button as HTMLButtonElement).click())
  await expect(page.locator('.motor')).toHaveCount(2)
  await page.keyboard.press('Enter')
  await expect(page.locator('#play')).toHaveText('Pause')
  await page.keyboard.press('v')
  await expect(page.locator('canvas')).toBeVisible()
})
