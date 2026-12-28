import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { INSTALL_MARGIN, installProblem, type DiskPort } from '../../src/main/updateSpace'

const MB = 1_000_000
const update = {
  platform: 'linux' as NodeJS.Platform,
  appImage: '/apps/hml.AppImage',
  file: '/home/u/.cache/hml-updater/pending/hml-2.0.0.AppImage'
}

/** An update of 100 MB in the cache, and an apps folder on disk `appsDisk` with `free` bytes. */
function disks(appsDisk: number, free: number): DiskPort {
  return {
    stat: (p) => (p === '/apps' ? { dev: appsDisk, size: 0 } : { dev: 1, size: 100 * MB }),
    statfs: vi.fn(() => ({ bavail: free / 1000, bsize: 1000, blocks: 1_000_000 }))
  }
}

describe('installProblem', () => {
  it('needs room for the whole update and a margin on another disk', () => {
    expect(installProblem(update, disks(2, 100 * MB + INSTALL_MARGIN))).toBeNull()
    expect(installProblem(update, disks(2, 100 * MB))).toBe(
      `There isn't enough space in /apps to install the update. Free up ${INSTALL_MARGIN / MB} MB and try again.`
    )
  })

  it('says how much is missing, rounded up', () => {
    expect(installProblem(update, disks(2, 100 * MB + INSTALL_MARGIN - 1000))).toContain(
      'Free up 1 MB and'
    )
  })

  it('counts in fragments, the unit of the free space', () => {
    // 1 MB. As blocks of `bsize` it would be 1 GB.
    const statfs = (): ReturnType<DiskPort['statfs']> => ({
      bavail: 1000,
      bsize: 1_000_000,
      frsize: 1000,
      blocks: 1_000_000
    })
    expect(installProblem(update, { ...disks(2, 0), statfs })).toContain("There isn't enough space")
  })

  it('needs no room on the same disk, where the file is only renamed', () => {
    const port = disks(1, 0)
    expect(installProblem(update, port)).toBeNull()
    expect(port.statfs).not.toHaveBeenCalled()
  })

  it("doesn't look on macOS and Windows, or outside an AppImage", () => {
    for (const platform of ['darwin', 'win32'] as const) {
      expect(installProblem({ ...update, platform }, disks(2, 0))).toBeNull()
    }
    expect(installProblem({ ...update, appImage: undefined }, disks(2, 0))).toBeNull()
  })

  it("doesn't block an update when it can't tell", () => {
    const fails = (): never => {
      throw new Error('EIO')
    }
    expect(installProblem(update, { ...disks(2, 0), statfs: fails })).toBeNull()
    expect(installProblem(update, { ...disks(2, 0), stat: fails })).toBeNull()
    const unknown = { bavail: 0, bsize: 4096, blocks: 0 }
    expect(installProblem(update, { ...disks(2, 0), statfs: () => unknown })).toBeNull()
  })

  it('works with the real file system', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'hml-space-'))
    const file = path.join(dir, 'update')
    writeFileSync(file, 'x')
    const at = { platform: 'linux' as const, appImage: path.join(dir, 'hml.AppImage'), file }
    expect(installProblem(at)).toBeNull()
  })
})
