import { PAL } from './race'

// Accumulate elapsed time, not the number of animation callbacks.
// A suspended tab must resume at a new time origin.
export class RaceClock {
  private last: number | undefined
  private remainder = 0

  suspend() {
    this.last = undefined
  }

  advance(now: number, step: () => void) {
    if (this.last !== undefined) this.remainder += Math.max(0, now-this.last) * PAL
    this.last = now
    while (this.remainder >= 1000) {
      this.remainder -= 1000
      step()
    }
    return this.remainder / 1000
  }
}
