// Offline stereo renders from the same Synth as the game, without motor noise.
import { build } from 'esbuild'
import { mkdirSync,writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
const full=process.argv.includes('--full')
const folder=resolve('dist/music')
mkdirSync(folder,{recursive:true})
const bundle=await build({entryPoints:['src/synth.ts'],bundle:true,format:'esm',write:false})
const {Synth,defaults}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
const rate=44100
for(const track of ['menu','race']) for(const version of ['sid','metal']) {
  const classic=version==='sid'
  const synth=new Synth(rate)
  synth.set({...defaults,classic,music:1})
  const ticks=track==='menu'?7168:2048
  const n=full?Math.floor(ticks*rate*19656/985248):rate*16
  const l=new Float32Array(n),r=l.slice()
  let pos=0
  for(let t=1;pos<n;t++) {
    if(track==='menu') synth.menu()
    else synth.step({tick:t+97,engines:[0,0],parity:t&1,falls:[-1,-1],flames:[0,0],contact:[0,0]})
    const end=Math.min(n,Math.floor(t*rate*19656/985248))
    synth.render(l,r,pos,end)
    pos=end
  }
  const wav=Buffer.alloc(44+4*n)
  wav.write('RIFF')
  wav.writeUInt32LE(wav.length-8,4)
  wav.write('WAVEfmt ',8)
  wav.writeUInt32LE(16,16)
  wav.writeUInt16LE(1,20)
  wav.writeUInt16LE(2,22)
  wav.writeUInt32LE(rate,24)
  wav.writeUInt32LE(4*rate,28)
  wav.writeUInt16LE(4,32)
  wav.writeUInt16LE(16,34)
  wav.write('data',36)
  wav.writeUInt32LE(4*n,40)
  let peak=0
  for(let i=0;i<n;i++) {
    peak=Math.max(peak,Math.abs(l[i]),Math.abs(r[i]))
    const gain=32767*Math.min(1,(n-i)/((full ? .015 : .35)*rate))
    wav.writeInt16LE(Math.round(l[i]*gain),44+4*i)
    wav.writeInt16LE(Math.round(r[i]*gain),46+4*i)
  }
  const name=track+'-'+version+(full?'-full':'')+'.wav'
  writeFileSync(resolve(folder,name),wav)
  console.log(name,peak.toFixed(3))
}
