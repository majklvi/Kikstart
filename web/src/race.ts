import model from './generated/model.json'
import { Routines } from './routines'

export const PAL = 985248 / 19656
export const courses = model.courses
export const columns = model.columns
export type Course = typeof courses[number]
export type Lane = 0 | 1
export const Action = { lift: 1, jump: 2, brake: 4, gas: 8 } as const
const terrainColor: Record<string, number> = { DAY: 5, NIGHT: 0, SNOW: 15 }

export function setColumn(m: Uint8Array, x: number, id: number) {
  const part = columns[id]
  if (!part || !Number.isInteger(x) || x < 0 || x >= 256)
    throw new RangeError('Bad track column ' + x + ': ' + id)
  m[0xf100 + x] = m[0xf200 + x] = id
  m[0xf000 + x] = part.flags
  for (let i = 0; i < 4; i++) m[0xec00 + i*256 + x] = part.heights[i]
}

export class Race {
  readonly logic = new Routines()
  readonly memory = this.logic.ram
  readonly engines = [0, 0]
  ticks = 0
  countdown = 97
  finished = false
  stopped = false
  previous: [number,number][]=[]

  constructor(readonly course: Course = courses[0], players: 1 | 2 = 1, leg = 1) {
    const m = this.memory
    if (course.ids.length !== 256 || !Object.hasOwn(terrainColor, course.weather))
      throw new Error('Invalid course')
    for (let i = 0; i < 256; i++) setColumn(m, i, course.ids[i])
    // $91AB, plus the PAL start phase and scratch bytes observed before GO.
    m[2] = 7
    m[0x20] = players
    m[0x23] = 249
    m[0x3b] = leg
    m[0x3d] = terrainColor[course.weather]
    m[0x40] = m[0x41] = 250
    m[0x42] = m[0x43] = 2
    m[0x48] = m[0x49] = 8
    m[0x5e] = m[0x5f] = 255
    m[0x64] = 8
    m[0x65] = 16
    m[0x69] = 140
    m[0x71] = 5
    m[0xeb] = 3
    m[0xf9] = 255
    m.fill(28, 0x7c00, 0x7fe8)
    this.pose()
  }

  private pose() {
    this.logic.run(0x9ba5)
    this.logic.run(0xa179)
    for (let lane = 0; lane < 2; lane++) {
      const speed = this.memory[0x4a+lane]
      this.memory[0x7ff8+lane] = 0xe5 + ((speed+16) >> 5)
    }
  }

  // Input sampled this frame is consumed on the following PAL tick.
  step(first = 0, second = 0) {
    const m = this.memory
    this.logic.triggered.fill(false)
    this.logic.falls.fill(0)
    this.logic.flames.fill(0)
    if (this.finished) return
    this.ticks++
    if (this.countdown) {
      this.countdown--
    } else if (this.stopped) {
      m[0x42] = m[0x43] = 1
      this.finished = --m[0x3c] === 0
    } else {
      if (m[0x42] === 2) {
        m[0x42] = m[0x43] = 7
        m[0x4a] = m[0x4b] = 64
      }
      this.engines[0] = m[0x4a]
      this.engines[1] = m[0x4b]
      this.logic.run(0x9573) // computer controls
      this.logic.run(0x92b8) // upper rider
      this.logic.run(0x92f7) // lower rider
      if (!(m[0x42] | m[0x43] | m[0x4a] | m[0x4b])) {
        this.stopped = true
        m[0x3c] = 64
      }
    }
    m[0xf9] = ~((first & 15) << 4 | (second & 15))
    m[0x23]++
    m[0x6a] = (m[0x6a] + 1) % 192
    this.pose()
  }

  time(lane: Lane) {
    const p = 0x7c5e + lane*0x208, m = this.memory
    return (m[p]-28)*1000 + (m[p+1]-28)*100 + (m[p+3]-28)*10 + m[p+4]-28
  }

  panel(lane:Lane) {
    const splits=this.previous.map(row=>row[lane])
    splits.push(this.time(lane))
    return {splits,total:splits.reduce((sum,t)=>sum+Math.min(t,9998),0)}
  }

  rider(lane: Lane) {
    const m = this.memory
    return {
      state: m[0x42+lane], speed: m[0x4a+lane], height: m[0x48+lane],
      scroll: 8*m[0x40+lane] + m[0x54+lane],
      needle: m[0x7ff8+lane]-0xe5, time: this.time(lane),
      layers: [4,3,2].map(n => n + 3*lane).filter(n => m[0xd015] & (1<<n)).map(n => ({
        x: m[0xd000+2*n]-24, y: m[0xd001+2*n]-50-104*lane,
        pointer: m[0x7ff8+n],
      })),
    }
  }
}
