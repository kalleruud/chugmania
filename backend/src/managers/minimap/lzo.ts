function fail(): never {
  throw new Error('Invalid LZO data')
}

export function lzoDecompress(input: Uint8Array, size: number): Uint8Array {
  const out = new Uint8Array(size)
  let ip = 0
  let op = 0

  const byte = (): number => {
    if (ip >= input.length) fail()
    return input[ip++]
  }
  const length = (t: number, base: number): number => {
    if (t !== 0) return t
    let extra = 0
    while (input[ip] === 0) {
      extra += 255
      ip++
      if (ip >= input.length) fail()
    }
    return extra + base + byte()
  }
  const literals = (count: number) => {
    if (ip + count > input.length || op + count > size) fail()
    out.set(input.subarray(ip, ip + count), op)
    ip += count
    op += count
  }
  const copy = (distance: number, count: number) => {
    const from = op - distance
    if (from < 0 || op + count > size) fail()
    for (let i = 0; i < count; i++) out[op + i] = out[from + i]
    op += count
  }

  let t = 0
  let state: 'loop' | 'first' | 'match' | 'next' = 'loop'
  if (input[0] > 17) {
    ip = 1
    t = input[0] - 17
    if (t < 4) state = 'next'
    else {
      literals(t)
      state = 'first'
    }
  }

  for (;;) {
    if (state === 'loop') {
      t = byte()
      if (t < 16) {
        literals(length(t, 15) + 3)
        state = 'first'
        continue
      }
      state = 'match'
      continue
    }
    if (state === 'first') {
      t = byte()
      if (t < 16) {
        copy(1 + 0x800 + (t >> 2) + (byte() << 2), 3)
        t = input[ip - 2] & 3
        state = t === 0 ? 'loop' : 'next'
        continue
      }
      state = 'match'
      continue
    }
    if (state === 'next') {
      literals(t)
      t = byte()
      state = 'match'
      continue
    }

    if (t >= 64) {
      copy(1 + ((t >> 2) & 7) + (byte() << 3), (t >> 5) + 1)
    } else if (t >= 32) {
      const count = length(t & 31, 31) + 2
      const low = byte()
      copy(1 + (low >> 2) + (byte() << 6), count)
    } else if (t >= 16) {
      const high = (t & 8) << 11
      const count = length(t & 7, 7) + 2
      const low = byte()
      const distance = high + (low >> 2) + (byte() << 6)
      if (distance === 0) {
        if (op !== size) fail()
        return out
      }
      copy(distance + 0x4000, count)
    } else {
      copy(1 + (t >> 2) + (byte() << 2), 2)
    }
    t = input[ip - 2] & 3
    if (t === 0) state = 'loop'
    else {
      literals(t)
      t = byte()
    }
  }
}
