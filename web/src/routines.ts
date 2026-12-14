import model from './generated/model.json'

// The racing routines use 8-bit wraparound, carry and N/Z across calls.
// This is a deliberately bounded subset of the supplied PAL program. No
// system ROM, device I/O, arbitrary PRG loader or cycle emulation.
export class Routines {
  readonly ram = new Uint8Array(65536)
  readonly triggered=[false,false]
  readonly falls = [0, 0]
  readonly flames = [0, 0]
  private readonly stack = new Uint16Array(256)

  constructor() {
    this.ram.set(model.physics, 0x92b8)
    this.ram.set(model.tables, 0x21d0)
  }

  run(pc: number, until?: readonly number[]) {
    const m = this.ram, stack = this.stack
    let a = 0, x = 0, y = 0, c = 0, nz = 0, sp = 0
    const word = () => m[pc++] | (m[pc++] << 8)
    const branch = (take: boolean) => {
      const offset = (m[pc++] << 24) >> 24
      if (take) pc += offset
    }
    const add = (value: number) => {
      const sum = a + value + c
      c = sum >> 8
      nz = a = sum & 255
    }
    const compare = (left: number, right: number) => {
      nz = (left - right) & 255
      c = +(left >= right)
    }

    for (let budget = 4096; budget > 0; budget--) {
      if (until?.includes(pc)) return
      if (pc < 0x92b8 || pc > 0xa371 || sp >= stack.length)
        throw new Error('Race routine outside program at $' + pc.toString(16))
      switch (m[pc++]) {
        case 0x60: // RTS
          if (!sp) return
          pc = stack[--sp]
          break
        case 0x20: { // JSR. Extract sound events instead of writing to SID.
          const source = pc - 1
          const target = word()
          if (target === 0x8dcf || target === 0x8dfa) {
            switch (source) {
              case 0x9845: this.triggered[0]=true; this.falls[0] = a; break
              case 0x9e19: this.triggered[1]=true; this.falls[1] = a; break
              case 0x9ad2: this.flames[0] = a; break
              case 0xa0a6: this.flames[1] = a; break
            }
          } else if (target !== 0x81eb) { // screen dispatcher outside race
            stack[sp++] = pc
            pc = target
          }
          break
        }
        case 0x4c: pc = word(); break
        case 0x10: branch(nz < 128); break
        case 0x30: branch(nz >= 128); break
        case 0x90: branch(!c); break
        case 0xb0: branch(!!c); break
        case 0xd0: branch(nz !== 0); break
        case 0xf0: branch(nz === 0); break
        case 0x08: stack[sp++] = (nz << 1) | c; break
        case 0x28: c = stack[--sp] & 1; nz = stack[sp] >> 1; break
        case 0x48: stack[sp++] = a; break
        case 0x68: nz = a = stack[--sp]; break
        case 0x18: c = 0; break
        case 0x38: c = 1; break
        case 0x24: pc++; break // BIT $8a immediately before the skipped screen call
        case 0xea: break
        case 0xaa: nz = x = a; break
        case 0xa8: nz = y = a; break
        case 0x98: nz = a = y; break
        case 0x88: nz = y = (y - 1) & 255; break
        case 0xc8: nz = y = (y + 1) & 255; break
        case 0xca: nz = x = (x - 1) & 255; break
        case 0xa0: nz = y = m[pc++]; break
        case 0xa2: nz = x = m[pc++]; break
        case 0xa4: nz = y = m[m[pc++]]; break
        case 0xa5: nz = a = m[m[pc++]]; break
        case 0xa6: nz = x = m[m[pc++]]; break
        case 0xa9: nz = a = m[pc++]; break
        case 0xad: nz = a = m[word()]; break
        case 0xb1: {
          const p = m[pc++]
          nz = a = m[((m[p] | (m[(p+1)&255] << 8)) + y) & 65535]
          break
        }
        case 0xb9: nz = a = m[word()+y]; break
        case 0xbc: nz = y = m[word()+x]; break
        case 0xbd: nz = a = m[word()+x]; break
        case 0x84: m[m[pc++]] = y; break
        case 0x85: m[m[pc++]] = a; break
        case 0x8d: m[word()] = a; break
        case 0x99: m[word()+y] = a; break
        case 0x9d: m[word()+x] = a; break
        case 0x05: nz = a |= m[m[pc++]]; break
        case 0x09: nz = a |= m[pc++]; break
        case 0x29: nz = a &= m[pc++]; break
        case 0x2d: nz = a &= m[word()]; break
        case 0x49: nz = a ^= m[pc++]; break
        case 0x65: add(m[m[pc++]]); break
        case 0x69: add(m[pc++]); break
        case 0x79: add(m[word()+y]); break
        case 0xe5: add(m[m[pc++]] ^ 255); break
        case 0xe9: add(m[pc++] ^ 255); break
        case 0xf9: add(m[word()+y] ^ 255); break
        case 0xc5: compare(a, m[m[pc++]]); break
        case 0xc9: compare(a, m[pc++]); break
        case 0xe0: compare(x, m[pc++]); break
        case 0xc6: nz = --m[m[pc++]] & 255; break
        case 0xe6: nz = ++m[m[pc++]] & 255; break
        case 0xee: nz = ++m[word()] & 255; break
        case 0xfe: nz = ++m[word()+x] & 255; break
        case 0x0a: c = a >> 7; nz = a = (a << 1) & 255; break
        case 0x4a: c = a & 1; nz = a >>= 1; break
        case 0x06:
        case 0x26: {
          const carry = m[pc-1] === 0x26 ? c : 0
          const p = m[pc++]
          c = m[p] >> 7
          nz = m[p] = ((m[p] << 1) | carry) & 255
          break
        }
        default: throw new Error('Unexpected opcode at $' + (pc-1).toString(16))
      }
    }
    throw new Error('Race routine exceeded instruction limit')
  }
}
