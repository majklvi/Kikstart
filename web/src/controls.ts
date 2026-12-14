import { Action } from './race'

const actions=[Action.gas,Action.brake,Action.lift,Action.jump]
const captions=['Throttle','Brake','Wheelie','Jump']
const defaults=['ArrowRight','ArrowLeft','ArrowUp','Space','KeyD','KeyA','KeyW','KeyS']
const reserved=['Enter','Escape','Tab','KeyV','KeyM','KeyF','KeyP','KeyQ','F5','F11','F12']
const labels:Record<string,string>={ArrowRight:'→',ArrowLeft:'←',ArrowUp:'↑',ArrowDown:'↓',Space:'Space'}
export function keyName(code:string) {return labels[code]??code.replace(/^(Key|Digit)/,'')}

function pads() {
  try {return Array.from(navigator.getGamepads?.()??[]).filter((g):g is Gamepad=>!!g?.connected)}
  catch {return []}
}
function padMask(pad:Gamepad) {
  const button=(i:number)=>pad.buttons[i]?.pressed
  return ((button(15)||button(7)||pad.axes[0]>.4)?Action.gas:0) |
    ((button(14)||button(6)||pad.axes[0]<-.4)?Action.brake:0) |
    ((button(12)||button(1)||pad.axes[1]<-.4)?Action.lift:0) |
    (button(0)?Action.jump:0)
}
export class Controls {
  private down=new Set<string>()
  private assigned=[-1,-1]
  private capture=-1
  private panel?:HTMLElement
  keys=defaults.slice()
  constructor(private save:()=>void,private loss:(player:number)=>void) {
    window.addEventListener('gamepaddisconnected',event=>this.disconnect(event.gamepad.index))
    window.addEventListener('gamepadconnected',()=>this.refresh())
    window.addEventListener('keyup',event=>{
      this.down.delete(event.code)
      this.indicate()
    })
  }
  load(keys:unknown) {
    if(Array.isArray(keys) && keys.length===8 && new Set(keys).size===8 &&
       keys.every(k=>typeof k==='string' && k && !reserved.includes(k))) this.keys=keys
  }
  clear() {this.down.clear();this.indicate()}
  close() {
    this.capture=-1
    this.panel=undefined
    this.clear()
  }
  private disconnect(index:number) {
    const player=this.assigned.indexOf(index)
    if(player<0) {this.refresh();return}
    this.assigned[player]=-1
    this.clear()
    this.refresh()
    this.loss(player)
  }
  read() {
    const connected=pads()
    return this.assigned.map((id,player)=>{
      const pad=connected.find(g=>g.index===id)
      if(id>=0 && !pad) this.disconnect(id)
      let mask=pad?padMask(pad):0
      for(let j=0;j<4;j++) if(this.down.has(this.keys[player*4+j])) mask|=actions[j]
      return mask
    })
  }
  key(e:KeyboardEvent) {
    if(this.capture>=0) {
      e.preventDefault()
      if(e.repeat) return true
      const code=e.code
      if(code==='Escape') {this.capture=-1;this.refresh();return true}
      if(!code || reserved.includes(code) || e.altKey || e.ctrlKey || e.metaKey || /^(Alt|Control|Meta)/.test(code) ||
        this.keys.some((k,i)=>k===code && i!==this.capture)) {
        this.panel!.querySelector('small')!.textContent='Key already in use or unavailable. Choose another.'
        return true
      }
      this.keys[this.capture]=code
      this.capture=-1
      this.save()
      this.refresh()
      return true
    }
    if(!this.keys.includes(e.code)) return false
    if(e.repeat) return true
    this.down.add(e.code)
    this.indicate()
    return true
  }
  private indicate() {
    this.panel?.querySelectorAll('[data-key]').forEach(el=>el.classList.toggle('held',this.down.has(this.keys[Number(el.getAttribute('data-key'))])))
  }
  configure(host:HTMLElement) {
    this.panel=host
    this.refresh()
  }
  private refresh() {
    const host=this.panel
    if(!host) return
    host.innerHTML='<small>Click a key to reassign it. Hold several keys to test them together.</small><div class="bindings"></div>'
    const grid=host.querySelector('.bindings')!
    for(const caption of ['Action','Player 1','Player 2',...captions,'Gamepad']) {
      const text=document.createElement('span')
      text.textContent=caption
      grid.append(text)
      if(captions.includes(caption)) for(let player=0;player<2;player++) {
        const index=player*4+captions.indexOf(caption)
        const button=document.createElement('button')
        button.type='button'
        button.dataset.key=String(index)
        button.setAttribute('aria-label',caption+', player '+(player+1)+', '+keyName(this.keys[index]))
        button.textContent=this.capture===index?'Press a key…':keyName(this.keys[index])
        button.onclick=()=>{this.capture=index;this.refresh()}
        grid.append(button)
      }
    }
    for(let i=0;i<2;i++) {
      const choice=document.createElement('select')
      choice.setAttribute('aria-label','Gamepad '+(i+1))
      choice.add(new Option('Keyboard','-1'))
      for(const g of pads()) choice.add(new Option((g.index+1)+' · '+g.id,String(g.index)))
      choice.value=String(this.assigned[i])
      choice.onchange=()=>{
        const id=Number(choice.value)
        if(id===this.assigned[1-i]) this.assigned[1-i]=-1
        this.assigned[i]=id
        this.refresh()
      }
      grid.append(choice)
    }
    const reset=document.createElement('button')
    reset.type='button'
    reset.textContent='Reset keys'
    reset.onclick=()=>{this.keys=defaults.slice();this.capture=-1;this.save();this.refresh()}
    const note=document.createElement('small')
    note.textContent='Press a button to detect your gamepad. Use right to accelerate, left to brake, up for a wheelie and the first button to jump.'
    host.append(reset,note)
    this.indicate()
  }
}
