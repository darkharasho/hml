import type { ChildProcess, spawn } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { describe, expect, it, vi } from 'vitest'
import { startAllDetached } from '../../../src/main/cli/startDetached'

const LAUNCHES = [
  ['/apps/hml.AppImage', 'nxm://repo/mods/1/files/1'],
  ['/apps/hml.AppImage', 'nxm://repo/mods/2/files/1']
]

/** A `spawn` whose processes each send `event`. */
const spawnThat = (event: string, ...args: unknown[]): typeof spawn & ReturnType<typeof vi.fn> =>
  vi.fn(() => {
    const child = Object.assign(new EventEmitter(), { unref: vi.fn() })
    setImmediate(() => child.emit(event, ...args))
    return child as unknown as ChildProcess
  }) as never

describe('startAllDetached', () => {
  it('starts each program without its output', async () => {
    const [spawn, warn] = [spawnThat('spawn'), vi.fn()]
    await startAllDetached(LAUNCHES, { spawn, warn })
    expect(spawn.mock.calls).toEqual(
      LAUNCHES.map(([program, link]) => [program, [link], { detached: true, stdio: 'ignore' }])
    )
    expect(warn).not.toHaveBeenCalled()
  })

  it('says so when a program is not found', async () => {
    const warn = vi.fn()
    await startAllDetached([['/gone']], { spawn: spawnThat('error', new Error('ENOENT')), warn })
    expect(warn.mock.calls).toEqual([['hml: HML could not be opened: ENOENT']])
  })

  it('says so when spawn itself throws, and still tries the others', async () => {
    const warn = vi.fn()
    const works = spawnThat('spawn')
    const spawn = vi.fn(works).mockImplementationOnce(() => {
      throw new Error('spawn ETXTBSY')
    })
    await startAllDetached(LAUNCHES, { spawn: spawn as never, warn })
    expect(warn.mock.calls).toEqual([['hml: HML could not be opened: spawn ETXTBSY']])
    expect(spawn).toHaveBeenCalledTimes(2)
  })
})
