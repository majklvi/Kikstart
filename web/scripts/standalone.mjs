import { readFileSync, writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'

const root=new URL('../dist/',import.meta.url)
const read=file=>readFileSync(new URL(file,root),'utf8')
const source=read('index.html')
const html=source
  .replace(/<script type="module" crossorigin src="(\.\/assets\/[^"]+\.js)"><\/script>/,(_,path)=>
    '<script type="module">'+read(path).replaceAll('</script','<\\/script')+'</script>')
  .replace(/<link rel="stylesheet" crossorigin href="(\.\/assets\/[^"]+\.css)">/,(_,path)=>
    '<style>'+read(path)+'</style>')
assert.ok(html.includes('<script type="module">') && html.includes('<style>'))
writeFileSync(new URL('Kikstart.html',root),html)
