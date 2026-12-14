import { Editor } from './editor'
import { Lobby } from './menu'
import { Tournament } from './tournament'
import { Action, Race } from './race'
import { RaceClock } from './clock'
import { Pixels } from './pixels'
import { VectorView, displayTime } from './vector'
import { AudioMix } from './audio'

const get=(selector:string)=>document.querySelector<HTMLElement>(selector)!
const drawing=get('#drawing'), canvas=document.querySelector('canvas')!
const panel=get('#panel'), play=get('#play'), again=get('#again')
let race=new Race(), clock=new RaceClock()
let mode:'ready'|'running'|'paused'|'done'|'between'='ready'
let retro=false
const editor=new Editor(drawing,canvas)
let testing=false
let screen:'editor'|'title'|'menu'|'race'='title'
let series=new Tournament([race.course],1)
const picker=document.querySelector<HTMLSelectElement>('select.course')!
const lobby=new Lobby(begin,()=>show('race'),player=>{
  if(player<series.players && mode==='running') {
    halt()
    get('p').textContent='Gamepad for player '+(player+1)+' disconnected. Open Controls or continue with the keyboard.'
  }
})
const controls=lobby.controls
const dialog=document.querySelector('dialog')!

const mix=new AudioMix()
let vector=new VectorView(drawing,race.course)
let pixels=new Pixels(canvas,race.course)

function preview() {
  const {letter}=race.course
  const frames=letter==='H'?211:letter==='F'?223:letter==='A'?213:175
  for(let n=0;n<frames;n++) {
    const gas=letter==='H'?n>=134:letter==='F'?n>=34:n>=114
    const jump=letter==='H' ? (n>=167 && n<171 || n>=196 && n<200) :
      letter==='F'?n>=113 && n<117:n>=193 && n<197
    race.step((gas?Action.gas:0)|(jump?Action.jump:0))
    vector.step(race)
  }
}
preview()
function draw() {
  if(retro) pixels.draw(race)
  else vector.draw(race)
  get('output').textContent=mode!=='running'?'':race.countdown ? String(Math.min(3,Math.ceil(race.countdown/32))) : race.ticks<116?'Start!':''
}
function select(original:boolean) {
  retro=original
  lobby.style(retro)
  mix.select(retro)
  drawing.hidden=retro
  canvas.hidden=!retro
  get('#vector').setAttribute('aria-pressed',String(!retro))
  get('#retro').setAttribute('aria-pressed',String(retro))
  if(screen==='race') draw()
}
let animation=0
function halt(done=false) {
  if(mode!=='running') return
  if(done) {
    series.finish(race)
    if(!testing) {
      lobby.register(series)
      if(lobby.custom && !editor.save()) get('#warning').textContent='Record not saved. Export JSON from the editor.'
    }
  }
  mode=done?(series.complete?'done':'between'):'paused'
  get('#leave').hidden=!testing && mode==='done'
  get('#reassign').hidden=done
  picker.disabled=mode!=='done'
  get('#home').hidden=false
  cancelAnimationFrame(animation)
  if(done) mix.finish()
  else mix.stop()
  controls.clear()
  clock.suspend()
  panel.classList.toggle('results',done)
  panel.hidden=false
  get('#status').textContent=mode==='between'?'Race '+series.results.length+' of 5':done?'Results':'Pause'
  const totals=[series.total(0),series.total(1)]
  const second=series.players===1?'Computer':lobby.names[1]
  get('#splits').textContent=done && series.tracks.length===5 ?
    series.results.map((t,i)=>series.tracks[i].letter+'  '+displayTime(t[0])+'  /  '+displayTime(t[1])).join('    ·    '):''
  get('p').textContent=done?`${lobby.names[0]}  ${displayTime(totals[0])}  ·  ${second}  ${displayTime(totals[1])}`:testing?'Test ride · '+race.course.title:picker.selectedOptions[0].text
  play.textContent=again.textContent=mode==='between'?'Next race':done?'Rematch':'Resume'
  draw()
}
function show(next:typeof screen,quick=true) {
  if(screen==='editor') editor.close()
  if(next==='menu'||next==='editor') mix.menu()
  if(next==='editor') {
    testing=false
    editor.open()
  }
  get('#leave').textContent=testing?'Back to editor':'Quit race'
  get('#home').textContent=testing?'Editor':'Menu'
  get('#source').hidden=next!=='menu'||!lobby.custom
  screen=next
  drawing.setAttribute('aria-hidden',String(next==='menu'||next==='title'))
  canvas.setAttribute('aria-hidden',String(next==='menu'||next==='title'))
  get('#title').hidden=next!=='title'
  get('#menu').hidden=next!=='menu'
  get('footer').hidden=next!=='race'
  get('#hint').hidden=next==='race'
  get('#hint').textContent=next==='title'?'Enter · Main menu':'A–X · Add course     Z · Random     Enter · Start series'
  get('#home').hidden=next!=='race' && next!=='editor'
  picker.hidden=next!=='race'||testing
  panel.hidden=true
  mode='ready'
  controls.clear()
  play.textContent=next==='title'?'Menu':next==='menu'?'Start series':'Start'
  if(next==='editor') {
    play.textContent='Test ride'
    get('#hint').textContent='← → · Move     Space · Stamp     Ctrl+Z · Undo     V · Graphics     Enter · Test'
    get('#screen').setAttribute('aria-label','Course editor')
    get('output').textContent=''
    document.title='Kikstart II · Editor'
  } else if(next==='race') {
    picker.disabled=false
    if(quick) picker.dispatchEvent(new Event('change'))
  } else {
    document.title='Kikstart II'
    get('#screen').setAttribute('aria-label',next==='title'?'Kikstart II':'Main menu')
    get('output').textContent=''
  }
}
function begin(plan:Tournament) {
  show('race',false)
  series=plan
  mode='between'
  toggle()
}
function mount() {
  picker.value=race.course.letter
  document.title='Kikstart II · '+race.course.title
  get('#screen').setAttribute('aria-label','Course '+race.course.letter)
  vector=new VectorView(drawing,race.course)
  pixels=new Pixels(canvas,race.course)
}
function toggle() {
  if(screen==='editor') {
    testing=true
    return begin(new Tournament([editor.draft.track],lobby.players))
  }
  if(screen==='title') return show('menu')
  if(screen==='menu') return get('#go').click()
  if(mode==='running') return halt()
  if(mode!=='paused') {
    if(mode==='done') series=new Tournament(series.tracks,series.players,series.hidden)
    if(mode==='ready') series=new Tournament([race.course],lobby.players)
    race=series.start()
    mount()
    mix.start()
    clock=new RaceClock()
  }
  if(mode==='paused') mix.resume()
  picker.disabled=true
  get('#home').hidden=true
  if(document.activeElement instanceof HTMLElement) document.activeElement.blur()
  mode='running'
  panel.hidden=true
  play.textContent='Pause'
  draw()
  animation=requestAnimationFrame(frame)
}
function frame(now:number) {
  if(mode!=='running') return
  const before=race.ticks
  const input=controls.read()
  if(mode!=='running') return
  clock.advance(now,()=>{
    if(!race.finished) {
      race.step(input[0],input[1])
      vector.step(race)
      mix.step(race)
    }
  })
  if(race.finished) return halt(true)
  if(before!==race.ticks) {
    draw()
  }
  animation=requestAnimationFrame(frame)
}
async function fullscreen() {
  if(document.fullscreenElement) await document.exitFullscreen()
  else await document.documentElement.requestFullscreen()
}
get('#vector').onclick=()=>select(false)
get('#retro').onclick=()=>select(true)
get('#sound').onclick=()=>mix.mute()
get('#levels').onclick=()=>{
  if(mode==='running') halt()
  mix.settings()
}
const detail=get('#detail')
function background(simple:boolean) {
  document.body.classList.toggle('simple',simple)
  detail.setAttribute('aria-pressed',String(simple))
}
let simple=matchMedia('(prefers-reduced-motion: reduce)').matches
try {simple=localStorage.getItem('kikstart:background')==='simple' ||
  (simple && localStorage.getItem('kikstart:background')!=='full')} catch {}
background(simple)
detail.onclick=()=>{
  simple=!simple
  background(simple)
  try {localStorage.setItem('kikstart:background',simple?'simple':'full')} catch {
    get('#warning').textContent='Background preference applies until you close this page.'
  }
}
get('#full').onclick=fullscreen
play.onclick=again.onclick=toggle
function catalog(custom=false) {
  lobby.use(custom?editor.draft.set:undefined)
  picker.replaceChildren()
  for(const course of lobby.catalog) picker.add(new Option(course.letter+' · '+course.title,course.letter))
  if(custom) picker.selectedIndex=editor.draft.index
}
catalog()
get('#editor').onclick=()=>{catalog();show('editor')}
get('#useSet').onclick=()=>{catalog(true);show('menu')}
get('#source').onclick=()=>{catalog();show('menu')}
get('#title').onclick=get('#home').onclick=()=>show(testing?'editor':'menu')
get('#leave').onclick=()=>{
  if(testing) return show('editor')
  picker.disabled=false
  picker.dispatchEvent(new Event('change'))
}
picker.onchange=()=>{
  mix.menu()
  picker.blur()
  const course=lobby.catalog[picker.selectedIndex]
  race=new Race(course)
  mount()
  panel.hidden=true
  play.textContent='Start'
  mode='ready'
  preview()
  draw()
}
for(const button of document.querySelectorAll('button')) button.addEventListener('click',()=>button.blur())
window.addEventListener('keydown',e=>{
  if(mix.open) return
  if(dialog.open) {
    if(e.code==='Space' && e.target instanceof HTMLButtonElement) return
    if(get('#details .bindings') && !(e.target instanceof HTMLSelectElement) && controls.key(e)) e.preventDefault()
    return
  }
  if((e.target instanceof HTMLSelectElement && e.target.offsetWidth>0) || (screen==='editor' && e.target instanceof HTMLInputElement)) {
    if(e.code==='Escape') e.target.blur()
    return
  }
  if(screen==='editor' && !(e.target instanceof HTMLButtonElement)) {
    if(e.code==='Escape') return show('menu')
    if(editor.key(e)) {e.preventDefault();return}
  }
  if(e.ctrlKey || e.metaKey || e.altKey || (e.target instanceof HTMLButtonElement && ['Enter','Space'].includes(e.code))) return
  if(screen==='menu') {
    if(e.code==='Escape') return show('title')
    if(!e.repeat) lobby.key(e)
    if(e.code==='Space') e.preventDefault()
    return
  }
  if(screen==='race' && mode==='running' && controls.key(e)) {e.preventDefault();return}
  if(e.repeat) return
  switch(e.code) {
    case 'Space': if(screen==='title') toggle(); break
    case 'Enter': case 'KeyP': toggle(); break
    case 'KeyB': if(!controls.keys.includes('KeyB')) detail.click(); break
    case 'KeyV': select(!retro); break
    case 'KeyM': mix.mute(); break
    case 'KeyQ': mix.toggleMusic(); break
    case 'KeyF': void fullscreen(); break
    case 'Escape': halt(); break
  }
})

window.addEventListener('blur',()=>halt())
document.addEventListener('visibilitychange',()=>{ if(document.hidden) halt() })
if(!document.fullscreenEnabled) get('#full').hidden=true
select(false)
show('title')
