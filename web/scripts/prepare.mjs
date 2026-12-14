import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'

const root = new URL('../../', import.meta.url)
const read = path => readFileSync(new URL(path, root))
const ram = Buffer.alloc(65536)
for (const [file, address] of Object.entries(JSON.parse(read('assets/sections.json')))) {
  ram.set(read(file), Number(address))
}
const set = ram.subarray(0xa400, 0xc000)

// Export only the rider routines and their tables. No disk image, loader,
// screen dumps, emulator or reference inputs are needed in the browser.
const slice = (start, end) => [...ram.subarray(start, end)]
const data = {
  physics: slice(0x92b8, 0xa372),
  tables: slice(0x21d0, 0x2540),
  columns: Array.from({length: 201}, (_, id) => ({
    flags: ram[0x2880 + id],
    heights: [0,1,2,3].map(h => ram[0x2950 + h*208 + id]),
    glyphs: [0,1,2,3,4,5].map(y => ram[0x800 + y*208 + id]),
  })),
  courses: read('assets/tracks/courses.csv').toString().trim().split(/\r?\n/).slice(1).map((line, i) => {
    const [letter, title, weather] = line.split(',')
    assert.equal(letter, String.fromCharCode(65+i))
    const ids = [...set.subarray(i*256, (i+1)*256)]
    assert.ok(ids.every(id => id < 201))
    return {letter, title, weather, ids}
  }),
}
assert.equal(data.courses.length, 24)
const out = new URL('../src/generated/', import.meta.url)
mkdirSync(out, {recursive:true})
writeFileSync(new URL('model.json', out), JSON.stringify(data))

const art = {
  font: slice(0x6000,0x6800), terrain: slice(0x6800,0x7000),
  colors: slice(0x1460,0x1560), weather: slice(0xd00,0xe00),
  theme: slice(0x2520,0x2538), sprites: slice(0x7000,0x7c00),
  extra: slice(0x5f40,0x6000), hud: slice(0x1fe8,0x208e),
  order: slice(0x23c0,0x2480),
  frames: Array.from({length:25}, (_,i) => {
    const n = i+1, source = ram[0x2480+n]+ram[0x24a0+n]*256
    return {offset:ram[0x24c0+n]+ram[0x24e0+n]*256-0x6800,
      bytes:slice(source,source+ram[0x2500+n]+1)}
  }),
  decor: JSON.parse(read('web/scripts/decor.json')),
  family: read('assets/tracks/columns.csv').toString().trim().split('\n').slice(1).map(row=>row.split(',')[2]),
}
writeFileSync(new URL('art.json',out),JSON.stringify(art))
// Keep English descriptions in the web build without editing the art studies.
for(const [name,n,description] of [
  ['day',1,'Two riders jumping over water on course A'],
  ['snow',2,'Snow-covered ramps on course F'],
  ['fall',3,'A rider falling near a fire on course H'],
  ['night',4,'Two riders passing fires on course H at night'],
]) {
  const image=read('art/studie-0'+n+'/web.svg').toString()
    .replace(/<title .*?<\/title>/,'<title id="name">Kikstart II</title>')
    .replace(/<desc .*?<\/desc>/,'<desc id="description">'+description+'</desc>')
  writeFileSync(new URL(name+'.svg',out),image)
}
// Lowercase lettering based on the supplied C64 title. Both screens and
// their glint masks share one outline in the study's 771-unit coordinate space.
const brand=[
  'M0 0H29V43L60 22H90L46 55L95 109H60L29 69V95H0Z',
  'M95 8H122V25H95Z M95 31H122V95H95Z',
  'M130 0H159V43L190 22H220L176 55L222 103H187L159 69V95H130Z',
  'M236 21H309V39H248V49H298L310 60V83L298 95H221V77H282V66H233L221 55V33Z',
  'M320 0H348V21H382V40H348V73L352 77H382V95H335L320 81Z',
  'M391 21H465L479 34V95H402L389 82V59L401 48H451V39H391Z M416 65V78H451V65Z',
  'M488 21H544L556 33V52H531V40H516V95H488Z',
  'M564 0H592V21H625V40H592V73L596 77H625V95H579L564 81Z',
  'M653 0H771V18H756V77H771V95H653V77H668V18H653Z M697 18V77H727V18Z',
].join(' ')
for(const name of ['title','menu']) {
  const image=read('art/studie-05/'+name+'-web.svg').toString()
    .replace(/(<path id="brand" [^>]* d=")[^"]+"/, '$1'+brand+'"')
    .replace('x="400" y="6"','x="478" y="34"')
    .replace('x="771" y="81"','x="771" y="80"')
  assert.ok(image.includes(brand))
  const label=name==='title'?'The Construction Set':'Main menu'
  writeFileSync(new URL(name+'.svg',out),image.replace(/<title .*?<\/title>/,
    '<title id="heading">Kikstart II · '+label+'</title>'))
  writeFileSync(new URL(name+'.png',out),read('assets/graphics/'+name+'.png'))
}

writeFileSync(new URL('notes.json',out),JSON.stringify({
  menu:slice(0x1ba8,0x1fe8), race:slice(0x2200,0x2300),
  pitch:slice(0x2de0,0x2e20), start:slice(0x2300,0x2380),
}))
// A Blob module also works in the self-contained file, with no network fetch.
const { build }=await import('esbuild')
await build({entryPoints:['src/processor.ts'],bundle:true,format:'esm',target:'es2022',
  minify:true,outfile:'src/generated/processor.js'})

const templates=read('assets/tracks/editor.csv').toString().trim().split(/\r?\n/).slice(1).map(row=>{
  const [key,name,,variant,,,width,hex]=row.split(',')
  const ids=hex.trim().split(' ').map(v=>parseInt(v,16))
  assert.equal(ids.length,Number(width))
  return {key,name,variant,ids}
})
assert.equal(templates.length,64)
writeFileSync(new URL('templates.json',out),JSON.stringify(templates))
