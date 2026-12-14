import type { CourseSet } from './sets'
import { mountTitle } from './title'
import pixels from './generated/title.png?inline'
import icons from './generated/menu.png?inline'
import menuArt from './generated/menu.svg?raw'
import { courses } from './race'
import { drawFive, recordsAfter, Tournament, type Records, type Players } from './tournament'
import { Controls, keyName } from './controls'
import { displayTime } from './vector'

const el=(id:string)=>document.getElementById(id)!
const storage='kikstart:players:1'
// Recognise the previous built-in placeholder in existing local profiles.
const playerName=(name:string)=>name==='HRÁČ 2'?'PLAYER 2':name
const dialog=document.querySelector('dialog')!
const details=el('details')

export class Lobby {
  catalog=courses
  custom?:CourseSet
  use(set?:CourseSet) {
    this.custom=set
    this.catalog=set?.tracks??courses
    this.choices=this.choices.map(c=>this.catalog[c.letter.charCodeAt(0)-65])
    this.render()
  }
  names=['SOUT','PLAYER 2']
  players:Players=1
  records:Records={}
  choices=courses.slice(0,5)
  hidden=false
  controls:Controls
  constructor(start:(series:Tournament)=>void,single:()=>void,loss:(player:number)=>void) {
    this.controls=new Controls(()=>this.save(),loss)
    this.load()
    mountTitle(el('title'))
    const svg=new DOMParser().parseFromString(menuArt,'image/svg+xml')
    const symbols=Array.from(svg.querySelectorAll('g[transform*=" 666)"]'))
    document.querySelectorAll('nav button').forEach((button,i)=>{
      const symbol=symbols[i]
      if(symbol) {
        symbol.removeAttribute('transform')
        symbol.setAttribute('stroke','currentColor')
        button.insertAdjacentHTML('afterbegin','<svg viewBox="-25 -25 50 50">'+symbol.outerHTML+'</svg>')
      }
    })
    el('retroCredits').firstElementChild!.setAttribute('style','background-image:url('+pixels+')')
    // Reuse the exact letter outlines from the study, including the counters.
    const brand=svg.getElementById('brand')!.getAttribute('d')
    const logo=svg.querySelector('use[fill="url(#chrome)"]')!.parentElement!
    const position=logo.getAttribute('transform')
    const stars=Array.from(logo.querySelectorAll('use')).filter(use=>use.getAttribute('xlink:href')==='#flash')
    const sparkles=(id:string)=>stars.map(use=>{
      const x=Number(use.getAttribute('x')),y=Number(use.getAttribute('y'))
      // Match the white stop of the skewed 116-unit stripe, including the
      // vertical position of each star. The peak of twinkle is at 50%.
      const travel=x+y*Math.tan(23*Math.PI/180)-116*.52
      const phase=.08+.31*(travel+170)/1020
      return `<g transform="translate(${x} ${y})">
        <g class="sparkle" style="--offset:${phase-.5}">
          <circle r="23" fill="url(#${id}-halo)"/>
          <path fill="#fff5bb" d="M-11-11L0-2 11-11 2 0 11 11 0 2-11 11-2 0Z"/>
          <path fill="white" d="M0-21L2-3 23 0 2 3 0 21-2 3-23 0-2-3Z"/>
        </g>
      </g>`
    }).join('')
    for(const id of ['menu','title']) {
      el(id).insertAdjacentHTML('beforeend',`<svg class="shine" viewBox="0 0 1520 855" aria-hidden="true">
        <defs>
          <clipPath id="${id}-letters"><path clip-rule="evenodd" d="${brand}"/></clipPath>
          <radialGradient id="${id}-halo">
            <stop stop-color="white"/>
            <stop offset=".36" stop-color="#fff5bf" stop-opacity=".65"/>
            <stop offset="1" stop-color="#87efff" stop-opacity="0"/>
          </radialGradient>
          <linearGradient id="${id}-glint">
            <stop stop-color="#bffbff" stop-opacity="0"/>
            <stop offset=".42" stop-color="#c5fbff" stop-opacity=".48"/>
            <stop offset=".52" stop-color="white"/>
            <stop offset=".65" stop-color="#fff5c9" stop-opacity=".38"/>
            <stop offset="1" stop-color="#f6feff" stop-opacity="0"/>
          </linearGradient>
        </defs>
        <g transform="${position}" stroke="none">
          <g clip-path="url(#${id}-letters)">
            <g class="sweep" fill="url(#${id}-glint)">
              <rect x="0" y="-10" width="116" height="130"/>
              <rect x="126" y="-10" width="21" height="130" opacity=".7"/>
            </g>
          </g>
          ${sparkles(id)}
        </g>
      </svg>`)
    }
    // Only the masthead is static. The credits and controls are live HTML.
    while(logo.nextSibling) logo.nextSibling.remove()
    el('credits').setAttribute('src','data:image/svg+xml;charset=utf-8,'+
      encodeURIComponent(new XMLSerializer().serializeToString(svg)))
    el('menu').style.setProperty('--symbols','url('+icons+')')
    el('go').onclick=()=>start(new Tournament(this.choices.slice(),this.players,this.hidden))
    el('single').onclick=single
    el('random').onclick=()=>{this.choices=drawFive().map(c=>this.catalog[c.letter.charCodeAt(0)-65]);this.hidden=true;this.render()}
    el('players').onclick=()=>{this.players=this.players===1?2:1;this.save();this.render()}
    el('names').onclick=()=>this.editNames()
    el('records').onclick=()=>this.showRecords()
    el('settings').onclick=el('reassign').onclick=()=>{
      this.open('Controls')
      this.controls.configure(details)
    }
    dialog.onclose=()=>{
      this.controls.close()
      if(dialog.returnValue==='ok' && details.querySelector('input')) {
        details.querySelectorAll('input').forEach((field,i)=>{
          this.names[i]=field.value.trim().slice(0,9)||this.names[i]
        })
        this.save()
        this.render()
      }
    }
    this.render()
  }
  private load() {
    try {
      const state=JSON.parse(localStorage.getItem(storage)??'{}')
      if(state.players===2) this.players=2
      if(Array.isArray(state.names) && state.names.length===2 &&
         state.names.every((s:unknown)=>typeof s==='string' && s.length<=9 && s.trim())) {
        this.names=[state.names[0],playerName(state.names[1])]
      }
      this.controls.load(state.keys)
      for(const {letter} of courses) {
        const score=state.records?.[letter]
        if(score && Number.isInteger(score.time) && score.time>0 && score.time<=5000 &&
          typeof score.name==='string' && score.name.length<=9) this.records[letter]={...score,name:playerName(score.name)}
      }
    } catch {el('warning').textContent='Could not load saved data.'}
  }
  save() {
    const {names,players,records}=this
    try {localStorage.setItem(storage,JSON.stringify({names,players,records,keys:this.controls.keys}))}
    catch {el('warning').textContent='Saving is unavailable. Changes last until you close this page.'}
    this.hints()
  }
  register(series:Tournament) {
    const leg=series.results.length-1
    const target=this.custom??this
    target.records=recordsAfter(target.records,series.tracks[leg].letter,series.results[leg],this.names,series.players)
    if(!this.custom) this.save()
  }
  style(retro:boolean) {
    document.body.classList.toggle('retro',retro)
    document.querySelector<HTMLImageElement>('#title img')!.src=pixels
    const credits=document.querySelector<HTMLImageElement>('#credits')!
    credits.hidden=retro
    el('retroCredits').hidden=!retro
  }
  hints() {
    document.querySelectorAll('footer kbd').forEach((k,i)=>{
      if(i<4) k.textContent=keyName(this.controls.keys[i])+
        (this.players===2?' / '+keyName(this.controls.keys[i+4]):'')
    })
  }
  private open(heading:string) {
    details.replaceChildren()
    el('heading').textContent=heading
    dialog.returnValue=''
    dialog.showModal()
  }
  private editNames() {
    this.open('Rider names')
    this.names.forEach((name,i)=>{
      const label=document.createElement('label')
      label.textContent='Player '+(i+1)
      const input=document.createElement('input')
      input.value=name
      input.maxLength=9
      label.append(input)
      details.append(label)
    })
    details.querySelector('input')!.select()
  }
  private showRecords() {
    this.open(this.custom?'Custom course records':'Course records')
    const list=document.createElement('div')
    list.className='scores'
    for(const course of this.catalog) {
      const best=(this.custom??this).records[course.letter]??{time:5000,name:'SOUT'}
      const row=document.createElement('div')
      for(const text of [course.letter,course.title,best.name,displayTime(best.time)]) {
        const field=document.createElement('span')
        field.textContent=text
        row.append(field)
      }
      list.append(row)
    }
    details.append(list)
  }
  private render() {
    el('one').textContent=this.names[0]
    el('two').textContent=this.players===2?this.names[1]:'Computer'
    el('players').lastChild!.textContent='Players · '+this.players
    el('legs').replaceChildren()
    this.choices.forEach((course,i)=>{
      const picker=document.createElement('select')
      picker.setAttribute('aria-label','Race '+(i+1))
      if(this.hidden) picker.add(new Option('?','?'))
      for(const c of this.catalog) picker.add(new Option(c.letter,c.letter))
      picker.value=this.hidden?'?':course.letter
      picker.title=this.hidden?'Hidden course':course.title
      picker.onchange=()=>{
        if(picker.value==='?') return
        this.choices[i]=this.catalog[picker.value.charCodeAt(0)-65]
        this.hidden=false
        this.render()
      }
      el('legs').append(picker)
    })
    this.hints()
  }
  key(e:KeyboardEvent) {
    if(e.key.toUpperCase()==='Z') el('random').click()
    else if(/^[A-X]$/.test(e.key.toUpperCase())) {
      this.choices.shift()
      this.choices.push(this.catalog[e.key.toUpperCase().charCodeAt(0)-65])
      this.hidden=false
      this.render()
    } else if(e.code==='Enter'||e.code==='Space') el('go').click()
    else if(e.code==='ArrowRight'||e.code==='ArrowLeft') {
      const buttons=Array.from(document.querySelectorAll<HTMLButtonElement>('nav button:enabled'))
      const i=buttons.findIndex(b=>b===document.activeElement)
      buttons[((i<0?0:i)+(e.code==='ArrowRight'?1:-1)+buttons.length)%buttons.length].focus()
    }
  }
}
