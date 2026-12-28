import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import {
  chmod,
  lstat,
  mkdir,
  mkdtemp,
  open,
  readdir,
  readFile,
  readlink,
  rename,
  rm,
  stat,
  symlink,
  truncate,
  writeFile
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { shimContents, type ShimTarget } from '../../src/main/cli/shim'
import {
  installedCommand,
  isKarui,
  repairLinuxEntries,
  runningAppImage
} from '../../src/main/linuxEntries'
import { linuxDesktopEntry } from '../../src/main/nexus/nxm'

const OLD = '/home/me/AppImages/hml-1.12.3.AppImage'
const NEW = '/home/me/AppImages/hml-1.13.0.AppImage'

let home: string
let nxmFile: string
let shim: string
beforeEach(async () => {
  home = await mkdtemp(path.join(tmpdir(), 'hml-entries-'))
  nxmFile = path.join(home, '.local', 'share', 'applications', 'hml-nxm.desktop')
  shim = path.join(home, '.local', 'bin', 'hml')
})
afterEach(() => rm(home, { recursive: true, force: true }))

const shimText = (...command: string[]): string =>
  shimContents({ platform: 'linux', home, command, pathEnv: '' } satisfies ShimTarget)

async function writeEntries(nxm: string, command: string): Promise<void> {
  await mkdir(path.dirname(nxmFile), { recursive: true })
  await mkdir(path.dirname(shim), { recursive: true })
  await writeFile(nxmFile, nxm)
  await writeFile(shim, command, { mode: 0o755 })
}

const entries = async (): Promise<string[]> => [
  await readFile(nxmFile, 'utf8'),
  await readFile(shim, 'utf8')
]

/** Repairs for an HML running from `appImage`, with only `present` on disk; keeps what it asked. */
async function repair(
  appImage: string,
  ...present: string[]
): Promise<{ nxm: boolean; shim: boolean; asked: string[] }> {
  const asked: string[] = []
  const r = repairLinuxEntries({
    home,
    appImage,
    exists: (p) => {
      asked.push(p)
      return present.includes(p)
    }
  })
  return { ...r, asked }
}

// Linux only: these are Linux files, with Linux paths and modes.
describe.skipIf(process.platform === 'win32')('repairLinuxEntries', () => {
  it('rewrites both entries when their AppImage is gone', async () => {
    await writeEntries(linuxDesktopEntry(OLD), shimText(OLD))
    expect(await repair(NEW, NEW)).toMatchObject({ nxm: true, shim: true })
    expect(await entries()).toEqual([linuxDesktopEntry(NEW), shimText(NEW)])
    expect((await stat(shim)).mode & 0o111).not.toBe(0)
  })

  it('is done when it returns, as HML quits right after an update moved it', async () => {
    await writeEntries(linuxDesktopEntry(OLD), shimText(OLD))
    const r = repairLinuxEntries({ home, appImage: NEW, exists: (p) => p === NEW })
    expect(r).toEqual({ nxm: true, shim: true })
    expect([readFileSync(nxmFile, 'utf8'), readFileSync(shim, 'utf8')]).toEqual([
      linuxDesktopEntry(NEW),
      shimText(NEW)
    ])
  })

  it('leaves entries alone while their AppImage still exists', async () => {
    const before = [linuxDesktopEntry(OLD), shimText(OLD)] as const
    await writeEntries(...before)
    expect(await repair(NEW, OLD, NEW)).toMatchObject({ nxm: false, shim: false })
    expect(await entries()).toEqual(before)
  })

  it("leaves a file HML didn't write alone", async () => {
    const foreign: [string, string][] = [
      [
        linuxDesktopEntry(OLD).replace(/^Name=.*$/m, 'Name=Another mod manager'),
        shimText(OLD).replace(/^# HML command line.*\n/m, '')
      ],
      // HML's own, changed by the user: a rewrite would lose the change.
      [linuxDesktopEntry(OLD) + 'Icon=mine\n', shimText(OLD).replace('exec ', 'FOO=1 exec ')],
      // A development build's command, which starts no AppImage.
      ['', shimText('/src/hml/electron', '/src/hml')]
    ]
    for (const before of foreign) {
      await writeEntries(...before)
      expect(await repair(NEW, NEW)).toEqual({ nxm: false, shim: false, asked: [] })
      expect(await entries()).toEqual(before)
    }
  })

  it('creates nothing when there are no entries', async () => {
    expect(await repair(NEW, NEW)).toEqual({ nxm: false, shim: false, asked: [] })
    expect(await readdir(home)).toEqual([])
  })

  it('repairs one entry without the other', async () => {
    await writeEntries(linuxDesktopEntry(OLD), shimText(OLD))
    await rm(nxmFile)
    expect(await repair(NEW, NEW)).toMatchObject({ nxm: false, shim: true })
    expect(await readdir(path.dirname(nxmFile))).toEqual([])
  })

  it('still repairs the hml command when the nxm entry cannot be read, then reports it', async () => {
    await writeEntries(linuxDesktopEntry(OLD), shimText(OLD))
    // A link to itself.
    await rm(nxmFile)
    await symlink(nxmFile, nxmFile)
    await expect(repair(NEW, NEW)).rejects.toThrow('ELOOP')
    expect(await readFile(shim, 'utf8')).toBe(shimText(NEW))
  })

  it('leaves a folder, a pipe and a link to the AppImage alone, unread', async () => {
    await writeEntries('', '')
    await rm(nxmFile)
    await mkdir(nxmFile)
    // Bigger than readFile can return: reading it would fail.
    const appImage = path.join(home, 'hml.AppImage')
    await writeFile(appImage, '')
    await truncate(appImage, 5 * 1024 ** 3)
    await rm(shim)
    await symlink(appImage, shim)
    expect(await repair(NEW, NEW)).toEqual({ nxm: false, shim: false, asked: [] })
    expect((await lstat(nxmFile)).isDirectory()).toBe(true)
    expect(await readlink(shim)).toBe(appImage)
    // Reading a pipe nothing writes to would never end.
    await rm(shim)
    execFileSync('mkfifo', [shim])
    expect(await repair(NEW, NEW)).toEqual({ nxm: false, shim: false, asked: [] })
  })

  it('rewrites the file a symlinked entry leads to and keeps the link', async () => {
    await writeEntries(linuxDesktopEntry(OLD), shimText(OLD))
    const dotfiles = path.join(home, 'dotfiles')
    await mkdir(dotfiles)
    for (const [name, file] of [
      ['nxm', nxmFile],
      ['hml', shim]
    ]) {
      await rename(file, path.join(dotfiles, name))
      await symlink(path.join(dotfiles, name), file)
    }
    expect(await repair(NEW, NEW)).toMatchObject({ nxm: true, shim: true })
    expect(await readlink(nxmFile)).toBe(path.join(dotfiles, 'nxm'))
    expect(await readlink(shim)).toBe(path.join(dotfiles, 'hml'))
    expect(await entries()).toEqual([linuxDesktopEntry(NEW), shimText(NEW)])
    expect((await readdir(dotfiles)).sort()).toEqual(['hml', 'nxm'])
  })

  it('replaces an entry in one step, so that a crash leaves the old one or the new one', async () => {
    await writeEntries(linuxDesktopEntry(OLD), shimText(OLD))
    await chmod(nxmFile, 0o600)
    const before = await stat(nxmFile)
    // Whoever has the old file open still reads all of it.
    const reader = await open(nxmFile)
    try {
      expect(await repair(NEW, NEW)).toMatchObject({ nxm: true, shim: true })
      expect(await reader.readFile('utf8')).toBe(linuxDesktopEntry(OLD))
    } finally {
      await reader.close()
    }
    const after = await stat(nxmFile)
    expect(after.ino).not.toBe(before.ino)
    expect(after.mode & 0o777).toBe(0o600)
    expect(await readdir(path.dirname(nxmFile))).toEqual([path.basename(nxmFile)])
    expect(await readdir(path.dirname(shim))).toEqual(['hml'])
  })

  // Root writes anywhere.
  it.skipIf(process.getuid?.() === 0)(
    'reports read-only entries, and entries in read-only folders, and leaves them whole',
    async () => {
      const before = [linuxDesktopEntry(OLD), shimText(OLD)] as const
      await writeEntries(...before)
      await chmod(nxmFile, 0o444)
      await chmod(shim, 0o555)
      await expect(repair(NEW, NEW)).rejects.toThrow('EACCES')
      expect(await entries()).toEqual(before)

      await chmod(nxmFile, 0o644)
      await chmod(shim, 0o755)
      const folders = [path.dirname(nxmFile), path.dirname(shim)]
      for (const dir of folders) await chmod(dir, 0o555)
      try {
        await expect(repair(NEW, NEW)).rejects.toThrow('EACCES')
        expect(await entries()).toEqual(before)
      } finally {
        for (const dir of folders) await chmod(dir, 0o755)
      }
    }
  )

  it.each([
    '/home/me/My Apps/hml.AppImage',
    `/home/me/it's "HML"/hml.AppImage`,
    '/home/me/$HOME/`x`/100%/%u.AppImage',
    '/home/me/back\\slash\\\\two/hml.AppImage',
    "/home/me/Téléchargements/' '/hml é.AppImage"
  ])('reads back a path with spaces, quotes, $, % and é: %s', async (odd) => {
    await writeEntries(linuxDesktopEntry(odd), shimText(odd))
    expect(await repair(NEW, odd, NEW)).toEqual({ nxm: false, shim: false, asked: [odd, odd] })
    expect(await repair(NEW, NEW)).toMatchObject({ nxm: true, shim: true })
    expect(await entries()).toEqual([linuxDesktopEntry(NEW), shimText(NEW)])
    // And the other way: HML now runs from the odd path.
    expect(await repair(odd, odd)).toMatchObject({ nxm: true, shim: true })
    expect(await entries()).toEqual([linuxDesktopEntry(odd), shimText(odd)])
  })
})

describe.skipIf(process.platform === 'win32')('installedCommand', () => {
  it('is what the hml command starts, if HML wrote it', async () => {
    expect(installedCommand(home)).toBeNull()
    await writeEntries('', shimText(NEW))
    expect(installedCommand(home)).toBe(NEW)
    await writeFile(shim, '#!/bin/sh\nexec something\n')
    expect(installedCommand(home)).toBeNull()
    await rm(shim)
    await symlink(shim, shim)
    expect(installedCommand(home)).toBeNull()
  })
})

describe.skipIf(process.platform === 'win32')('runningAppImage', () => {
  let mount: string
  beforeEach(async () => {
    mount = path.join(home, '.mount_hml')
    for (const dir of [mount, `${mount}X`]) {
      await mkdir(dir)
      for (const program of ['hml', 'hml-host']) await writeFile(path.join(dir, program), '')
    }
  })

  const ask = async (
    o: { env?: NodeJS.ProcessEnv; execPath?: string; isPackaged?: boolean; platform?: string } = {}
  ): Promise<string | null> =>
    runningAppImage({
      platform: (o.platform ?? 'linux') as NodeJS.Platform,
      isPackaged: o.isPackaged ?? true,
      env: o.env ?? { APPIMAGE: NEW, APPDIR: mount },
      execPath: o.execPath ?? path.join(mount, 'hml')
    })

  it.each(['hml', 'hml-host'])('is $APPIMAGE when %s runs inside $APPDIR', async (program) => {
    expect(await ask({ execPath: path.join(mount, program) })).toBe(NEW)
  })

  it('compares real paths', async () => {
    const link = path.join(home, 'link')
    await symlink(mount, link)
    expect(await ask({ env: { APPIMAGE: NEW, APPDIR: `${link}/` } })).toBe(NEW)
    expect(await ask({ execPath: path.join(link, 'hml') })).toBe(NEW)
    // Inside by name only: the program itself is somewhere else.
    await symlink(path.join(`${mount}X`, 'hml'), path.join(mount, 'elsewhere'))
    expect(await ask({ execPath: path.join(mount, 'elsewhere') })).toBeNull()
  })

  it("is null when $APPIMAGE and $APPDIR are another app's", async () => {
    expect(await ask({ execPath: path.join(`${mount}X`, 'hml') })).toBeNull()
    expect(await ask({ execPath: process.execPath })).toBeNull()
  })

  it.each([
    ['no APPDIR', { APPIMAGE: NEW }],
    ['an empty APPDIR', { APPIMAGE: NEW, APPDIR: '' }],
    ['an APPDIR that is gone', { APPIMAGE: NEW, APPDIR: '/nowhere/.mount_hml' }]
  ])('is null with %s', async (_what, env) => {
    expect(await ask({ env })).toBeNull()
  })

  it('is null without an AppImage, unpackaged or off Linux', async () => {
    expect(await ask({ env: { APPDIR: mount } })).toBeNull()
    expect(await ask({ env: { APPIMAGE: '', APPDIR: mount } })).toBeNull()
    expect(await ask({ isPackaged: false })).toBeNull()
    expect(await ask({ platform: 'win32' })).toBeNull()
  })
})

describe('isKarui', () => {
  it('is true only where KarUI sets its version', () => {
    expect(isKarui({ ...process.versions, electron: '44.8.0' })).toBe(false)
    expect(isKarui({ ...process.versions, electron: '44.8.0', karui: '0.4.0' })).toBe(true)
  })
})
