import { readFileSync } from 'node:fs'
import { test, expect } from 'vitest'
import { Action, Race, courses, columns, setColumn } from '../src/race'
import { Routines } from '../src/routines'

function csv(path: string) {
  const [header, ...lines] = readFileSync(new URL('../../'+path, import.meta.url), 'utf8').trim().split(/\r?\n/)
  const names = header.split(',')
  return lines.map(line => {
    const values = line.split(',')
    return Object.fromEntries(names.map((name,i) => [name, values[i]]))
  })
}
const hex = (s: string) => parseInt(s.slice(1),16)

test('24 tracks × 256 columns, materials and four height samples', () => {
  const profiles = csv('assets/tracks/profile.csv')
  expect(profiles).toHaveLength(24*256)
  expect(courses).toHaveLength(24)
  for (const [index, course] of courses.entries()) {
    const m = new Race(course).memory
    for (let x=0; x<256; x++) {
      const r = profiles[256*index+x]
      expect([course.letter, x, m[0xf200+x], m[0xf000+x],
        ...[0,1,2,3].map(i => m[0xec00+256*i+x])]).toEqual(
        [r.course,+r.position,+r.id,hex(r.flags),+r.h0,+r.h1,+r.h2,+r.h3])
    }
  }
})

const cases = csv('assets/tracks/tests.csv')
test('all original limits supplied', () => expect(cases).toHaveLength(20))
test.each(cases)('boundary $entry / $column speed $speed input $input_f9 depth $depth', r => {
  const logic = new Routines(), m = logic.ram
  const id = hex(r.column), entry = hex(r.entry)
  m[0x68] = columns[id].flags
  if (entry === 0x9a3b) {
    m[0x42] = 7
    m[0x4a] = +r.speed
    logic.run(entry, [0x9a4f,0x9c88])
  } else if (entry === 0x94b2) {
    m[0x42] = 7
    m[0x48] = 32
    m[0x4a] = +r.speed
    m[0xf9] = hex(r.input_f9)
    for (let i=-1; i<=1; i++) setColumn(m, 7+i, id+i)
    logic.run(entry, [0x94d0])
    expect(m[0x4c]).toBe(+r.vertical_velocity)
  } else {
    expect(entry).toBe(0x99de)
    m[0x42] = 8
    m[0x64] = columns[id].heights[0]
    m[0x48] = m[0x64] - Number(r.depth)
    logic.run(entry, [0x99e5,0x9a03,0x9c88])
  }
  expect(m[0x42]).toBe(+r.state_after)
})

test('PAL A · all 3276 VICE frames, including countdown and finish', () => {
  const race = new Race()
  const rows = csv('analysis/vice/track-a.csv')
  expect(rows).toHaveLength(3276)
  const addresses = Object.keys(rows[0]).filter(k => k.startsWith('$'))
  let recovery = 0
  for (const [i,r] of rows.entries()) {
    expect(+r.frame).toBe(1297+i)
    const input = { '':0, right:Action.gas, 'right+fire':Action.gas|Action.jump }[r.port1]
    if (input === undefined) throw new Error(r.port1)
    race.step(input)
    for (const k of addresses) {
      const addr = hex(k), actual = race.memory[addr]
      if (actual === +r[k]) continue
      const lane = addr >= 0x7ffa ? +(addr >= 0x7ffd) : addr & 1
      const who = addr >= 0x40 && addr <= 0x71 || addr >= 0x7ff8 ? 'P'+(lane+1) : 'shared'
      throw new Error('VICE '+r.frame+' '+who+' '+k+': expected '+r[k]+', got '+actual)
    }
    for (const lane of [0,1] as const) {
      const expected = +r['time'+(lane+1)].replace('.','')
      if (race.time(lane) !== expected)
        throw new Error('VICE '+r.frame+' P'+(lane+1)+' timer: expected '+expected+', got '+race.time(lane))
    }
    if (+r.frame === 2155) recovery = race.time(0)
    if (+r.frame === 2419) expect(race.time(0)-recovery).toBe(1056)
  }
  expect([race.time(0),race.time(1),race.stopped]).toEqual([7020,3694,true])
})
