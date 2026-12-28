import { describe, expect, it } from 'vitest'
import { launchesAfterCli, type TurnedAway } from '../../../src/main/cli/turnedAway'

const OWN = '/apps/hml-1.0.0.AppImage'
const NEW = '/apps/hml-2.0.0.AppImage'
const link = (id: number): string => `nxm://repo/mods/${id}/files/1?key=k`

/** The launches with only `files` on disk. The command itself runs from `own`. */
const launches = (
  turnedAway: TurnedAway[],
  files: string[] = [OWN],
  o: { own?: string[]; installed?: string | null } = {}
): string[][] =>
  launchesAfterCli(turnedAway, {
    own: o.own ?? [OWN],
    installed: () => o.installed ?? null,
    isFile: (p) => files.includes(p)
  })
const opened = (args: string[] = [], data: unknown = {}): TurnedAway => ({
  argv: ['/mnt/hml', ...args],
  data
})

describe('launchesAfterCli', () => {
  it('starts nothing when nobody opened HML meanwhile', () => {
    expect(launches([])).toEqual([])
  })

  it('starts HML once, however often it was opened', () => {
    expect(launches([opened(), opened(['--flag'])])).toEqual([[OWN]])
  })

  it('hands every link over, and needs no launch besides', () => {
    expect(launches([opened([link(1)]), opened(), opened([link(2)])])).toEqual([
      [OWN, link(1)],
      [OWN, link(2)]
    ])
  })

  it('keeps the arguments a dev build is started with', () => {
    const own = ['/bin/electron', '/src/hml']
    expect(launches([opened([link(1)])], ['/bin/electron'], { own })).toEqual([[...own, link(1)]])
  })

  it('starts the AppImage that was opened, which an update may have renamed', () => {
    const data = { appImage: NEW }
    expect(launches([opened([], data)], [NEW])).toEqual([[NEW]])
    expect(launches([opened([link(1)], data), opened([], data)], [NEW])).toEqual([[NEW, link(1)]])
    // The one whose own file is still there does not decide for the other.
    expect(launches([opened(), opened([], data)], [OWN, NEW])).toEqual([[NEW]])
  })

  it('starts nothing that another process made up', () => {
    for (const data of [
      undefined,
      null,
      'x',
      {},
      { appImage: 1 },
      { appImage: '' },
      { appImage: 'relative.AppImage' },
      { appImage: '/apps/missing.AppImage' }
    ]) {
      expect(launches([opened([], data)], [OWN, 'relative.AppImage', ''])).toEqual([[OWN]])
    }
  })

  it('goes by the installed hml command when its own file is gone too', () => {
    // An Electron HML that hands over to a KarUI one can't pass its path on.
    expect(launches([opened([link(1)])], [NEW], { installed: NEW })).toEqual([[NEW, link(1)]])
    expect(launches([opened()], [], { installed: NEW })).toEqual([[OWN]])
  })
})
