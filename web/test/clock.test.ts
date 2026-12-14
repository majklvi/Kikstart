import { test, expect } from 'vitest'
import { RaceClock } from '../src/clock'
import { Race, Action } from '../src/race'

function drive(hz: number) {
  const race = new Race()
  const clock = new RaceClock()
  for (let frame=0; frame<=hz*66; frame++) {
    clock.advance(frame*1000/hz, () => {
      const n = 1297 + race.ticks
      race.step((n>=1411 ? Action.gas : 0) | (n>=1490 && n<1494 ? Action.jump : 0))
    })
  }
  expect(race.finished).toBe(true)
  expect([race.time(0),race.time(1)]).toEqual([7020,3694])
  return Buffer.from(race.memory)
}

test('60, 120 and 144 Hz yield identical simulation state', () => {
  const reference = drive(60)
  for (const hz of [120,144]) expect(drive(hz).equals(reference)).toBe(true)
})

test('no wall-clock catch-up after suspension', () => {
  const clock = new RaceClock()
  let ticks = 0
  const tick = () => ticks++
  clock.advance(0,tick)
  clock.advance(10,tick)
  clock.suspend()
  clock.advance(60010,tick)
  expect(ticks).toBe(0)
  clock.advance(60020,tick)
  expect(ticks).toBe(1)
})

test('two riders can accelerate and brake independently', () => {
  const race = new Race(undefined,2)
  while (race.countdown) race.step()
  for (let i=0; i<5; i++) race.step(Action.gas,Action.brake)
  expect(race.rider(0).speed).toBeGreaterThan(64)
  expect(race.rider(1).speed).toBeLessThan(64)
})
