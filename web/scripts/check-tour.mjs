// Usage: node scripts/check-tour.mjs <DOS /C output directory>
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { join } from 'node:path'

const folder = process.argv[2]
assert.ok(folder, 'Expected DOS /C output directory')
const paths = readFileSync(join(folder, 'PATHS.BIN'))
const tour = readFileSync(join(folder, 'TOUR.BIN'))
const expected = JSON.parse(readFileSync(new URL('../test/tour.json', import.meta.url), 'utf8'))
assert.equal(tour.length, 24*24)
let offset = 0
for (let i=0; i<24; i++) {
  const letter = String.fromCharCode(65+i)
  const record = tour.subarray(i*24, (i+1)*24)
  const steps = record.readUInt16LE()
  const path = createHash('sha256').update(paths.subarray(offset, offset+4*steps)).digest('hex')
  assert.deepEqual({steps, path, final: record.subarray(2).toString('hex')}, expected[letter], letter)
  offset += 4*steps
}
assert.equal(offset, paths.length)
console.log(offset/4, 'DOS steps verified')
