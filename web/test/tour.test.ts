import { createHash } from 'node:crypto'
import { test, expect } from 'vitest'
import { Action, Race, courses } from '../src/race'
import reference from './tour.json'

// Independent DOS /C run verified by dos/tour.py. PATHS.BIN holds the two
// column numbers and two rider states per step. TOUR.BIN has the final RAM.
test.each(courses)('full throttle on $letter: $title', course => {
  const race = new Race(course)
  const expected = reference[course.letter as keyof typeof reference]
  while (race.countdown) race.step(Action.gas)
  const path = createHash('sha256')
  const m = race.memory
  let steps = 0
  while (!race.stopped && steps < 8000) {
    race.step(Action.gas)
    path.update(m.subarray(0x40,0x44))
    steps++
  }
  expect(steps).toBe(expected.steps)
  expect(path.digest('hex')).toBe(expected.path)
  const final = [...m.slice(0x40,0x4c), ...m.slice(0x7c5e,0x7c63), ...m.slice(0x7e66,0x7e6b)]
  expect(Buffer.from(final).toString('hex')).toBe(expected.final)
})
