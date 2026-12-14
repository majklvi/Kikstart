import type { Page } from '@playwright/test'

declare global {
  interface Window { paintAt:(tick:number)=>void }
}

export async function controlTime(page:Page) {
  // Supply frame timestamps to the built app. All input goes through its keyboard handlers.
  await page.addInitScript(()=>{
    const frames=new Map<number,FrameRequestCallback>()
    let next=0
    window.requestAnimationFrame=cb=>{frames.set(++next,cb);return next}
    window.cancelAnimationFrame=id=>{frames.delete(id)}
    window.paintAt=tick=>{
      const pending=[...frames.values()]
      frames.clear()
      for(const cb of pending) cb(tick*1000*19656/985248)
    }
  })
}
