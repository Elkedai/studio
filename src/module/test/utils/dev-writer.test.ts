import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createPathDebouncedWriter } from '../../src/runtime/utils/dev-writer'

describe('createPathDebouncedWriter', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('writes every path when two paths are saved within the wait window', async () => {
    const write = vi.fn(async () => {})
    const writer = createPathDebouncedWriter(write, 100)

    const a = writer.write('pages/a.md', 'A')
    const b = writer.write('pages/b.md', 'B')
    await vi.advanceTimersByTimeAsync(100)
    await Promise.all([a, b])

    expect(write).toHaveBeenCalledTimes(2)
    expect(write).toHaveBeenCalledWith('pages/a.md', 'A')
    expect(write).toHaveBeenCalledWith('pages/b.md', 'B')
  })

  it('writes the same path once with the last value and resolves every caller', async () => {
    const write = vi.fn(async () => {})
    const writer = createPathDebouncedWriter(write, 100)

    const first = writer.write('pages/a.md', 'one')
    const second = writer.write('pages/a.md', 'two')
    await vi.advanceTimersByTimeAsync(100)

    await expect(first).resolves.toBeUndefined()
    await expect(second).resolves.toBeUndefined()
    expect(write).toHaveBeenCalledTimes(1)
    expect(write).toHaveBeenCalledWith('pages/a.md', 'two')
  })

  it('rejects the caller when the write fails', async () => {
    const writer = createPathDebouncedWriter(async () => {
      throw new Error('PUT failed')
    }, 100)

    const saved = writer.write('pages/a.md', 'A')
    const assertion = expect(saved).rejects.toThrow('PUT failed')
    await vi.advanceTimersByTimeAsync(100)
    await assertion
  })

  it('runs writes to one path in order, never concurrently', async () => {
    const order: string[] = []
    let release: () => void = () => {}
    const write = vi.fn(async (_path: string, value: string) => {
      order.push(`start ${value}`)
      if (value === 'one') {
        await new Promise<void>((resolve) => {
          release = resolve
        })
      }
      order.push(`end ${value}`)
    })
    const writer = createPathDebouncedWriter(write, 100)

    const first = writer.write('pages/a.md', 'one')
    await vi.advanceTimersByTimeAsync(100)
    const second = writer.write('pages/a.md', 'two')
    await vi.advanceTimersByTimeAsync(100)
    release()
    await Promise.all([first, second])

    expect(order).toEqual(['start one', 'end one', 'start two', 'end two'])
  })

  it('discard cancels a pending write and waits for one in flight', async () => {
    const write = vi.fn(async () => {})
    const writer = createPathDebouncedWriter(write, 100)

    const pending = writer.write('pages/a.md', 'A')
    await writer.discard('pages/a.md')
    await vi.advanceTimersByTimeAsync(100)

    await expect(pending).resolves.toBeUndefined()
    expect(write).not.toHaveBeenCalled()
  })
})
