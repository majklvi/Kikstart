import moduleText from './generated/processor.js?raw'
import art from './generated/art.json'
import { defaults } from './synth'
import type { Message } from './processor'
import type { Race } from './race'

export class AudioMix {
  private ctx?:AudioContext
  private node?:AudioWorkletNode
  private pending:Message[]=[]
  private inMenu=true
  private active=false
  private surface=['','']
  private mix={...defaults}
  private retro=false
  private style='auto'
  private readonly dialog=document.querySelector<HTMLDialogElement>('#mixer')!
  private readonly mode=document.querySelector<HTMLSelectElement>('#audioStyle')!
  private readonly music=document.querySelector<HTMLInputElement>('#musicLevel')!
  private readonly fx=document.querySelector<HTMLInputElement>('#effectLevel')!
  private readonly paused=document.querySelector<HTMLInputElement>('#pauseMusic')!

  constructor() {
    if(typeof AudioContext==='undefined' || typeof AudioWorkletNode==='undefined') {
      this.failed=true
      this.mix.enabled=false
      for(const id of ['levels','sound']) document.getElementById(id)!.toggleAttribute('disabled',true)
      document.getElementById('warning')!.textContent='This browser cannot play game audio. Try Chromium or Firefox.'
    }
    try {
      const saved=JSON.parse(localStorage.getItem('kikstart:audio:1')??'{}')
      if(['auto','classic','enhanced'].includes(saved.style)) this.style=saved.style
      for(const key of ['music','fx'] as const) {
        if(typeof saved[key]==='number' && saved[key]>=0 && saved[key]<=1) this.mix[key]=saved[key]
      }
      this.mix.paused=saved.paused===true
      this.mix.enabled=saved.enabled!==false
    } catch { /* Defaults also work with disabled storage. */ }
    if(this.failed) this.mix.enabled=false
    this.mode.value=this.style
    this.music.value=String(Math.round(this.mix.music*100))
    this.fx.value=String(Math.round(this.mix.fx*100))
    this.paused.checked=this.mix.paused
    this.dialog.oninput=()=>{
      this.style=this.mode.value
      this.mix.music=Number(this.music.value)/100
      this.mix.fx=Number(this.fx.value)/100
      this.mix.paused=this.paused.checked
      this.publish(true)
    }
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden) void this.ctx?.suspend()
      else if(this.active) void this.ctx?.resume()
    })
  }
  get open() {return this.dialog.open}
  settings() {this.dialog.showModal()}
  mute() {if(this.failed) return;this.mix.enabled=!this.mix.enabled;this.publish(true)}
  toggleMusic() {
    this.paused.checked=this.mix.paused=!this.mix.paused
    this.publish(true)
  }
  select(retro:boolean) {this.retro=retro;this.publish(false)}
  private publish(save:boolean) {
    this.mix.classic=this.style==='auto'?this.retro:this.style==='classic'
    document.getElementById('sound')!.setAttribute('aria-pressed',String(this.mix.enabled))
    document.getElementById('levels')!.classList.toggle('quiet',this.mix.paused || !this.mix.music)
    document.getElementById('musicValue')!.textContent=this.music.value+' %'
    document.getElementById('fxValue')!.textContent=this.fx.value+' %'
    if(save) {
      try {localStorage.setItem('kikstart:audio:1',JSON.stringify({...this.mix,style:this.style}))}
      catch {document.getElementById('warning')!.textContent='Could not save audio settings.'}
    }
    if(this.ctx && !this.failed) this.send({type:'mix',values:{...this.mix}})
  }
  private send(message:Message) {
    if(this.node) this.node.port.postMessage(message)
    else this.pending.push(message)
  }
  private async connect(ctx:AudioContext) {
    const url=location.protocol==='file:'?'data:text/javascript;charset=utf-8,'+encodeURIComponent(moduleText):
      URL.createObjectURL(new Blob([moduleText],{type:'text/javascript'}))
    try {
      await ctx.audioWorklet.addModule(url)
      const node=new AudioWorkletNode(ctx,'kikstart-sid',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2]})
      node.onprocessorerror=()=>this.error()
      node.connect(ctx.destination)
      this.node=node
      for(const message of this.pending) node.port.postMessage(message)
      this.pending=[]
    } catch (error) {console.warn('AudioWorklet',error);this.error()}
    finally {if(url.startsWith('blob:')) URL.revokeObjectURL(url)}
  }
  private failed=false
  private error() {
    this.failed=true
    this.pending=[]
    document.getElementById('warning')!.textContent='Could not start audio. Try opening the game on localhost.'
  }
  resume() {
    this.active=true
    if(this.failed) return
    try {
      if(!this.ctx) {
        this.ctx=new AudioContext({latencyHint:'interactive'})
        this.publish(false)
        void this.connect(this.ctx)
      }
      void this.ctx.resume().catch(()=>this.error())
    } catch {this.error()}
  }
  stop() {this.active=false;void this.ctx?.suspend()}
  finish() {
    if(!this.failed) this.send({type:'finish'})
  }
  menu() {
    if(!this.active) this.resume()
    if(!this.inMenu && !this.failed) this.send({type:'menu'})
    this.inMenu=true
  }
  start() {
    this.surface=['','']
    this.inMenu=false
    this.resume()
    if(!this.failed) this.send({type:'start'})
  }
  step(race:Race) {
    if(this.failed) return
    const m=race.memory
    const contact=this.surface.map((old,i)=>{
      const x=(m[0x40+i]+7)&255
      const family=art.family[race.course.ids[x]]
      const grounded=m[0x42+i]===7
      this.surface[i]=grounded?family:''
      if(!grounded || old===family || race.ticks<=98) return 0
      if(['M','R','W'].includes(family)) return 2
      if(['K','L','I','Q'].includes(family)) return 3
      return 1
    })
    this.send({type:'step',frame:{
      tick:race.ticks, parity:(m[0x23]-1)&1,
      engines:race.stopped?[0,0]:race.engines.slice(),
      falls:race.logic.falls.map((v,i)=>race.logic.triggered[i]?v:-1),
      flames:race.logic.flames.slice(),contact,
    }})
  }
}
