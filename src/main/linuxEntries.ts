import { promises as fs } from 'node:fs'
import path from 'node:path'
import { installShim, shimContents, shimFile, type ShimTarget } from './cli/shim'
import { linuxDesktopEntry, nxmDesktopFile } from './nexus/nxm'

/** True on KarUI; false on Electron. */
export function isKarui(versions: NodeJS.ProcessVersions): boolean {
  return versions.karui !== undefined
}

/**
 * The AppImage this installed HML runs from, or null. Whatever an AppImage starts (a terminal, an
 * editor) inherits its APPIMAGE and APPDIR, so they are HML's only if its program is inside APPDIR.
 */
export async function runningAppImage(o: {
  platform: NodeJS.Platform
  isPackaged: boolean
  env: NodeJS.ProcessEnv
  execPath: string
}): Promise<string | null> {
  const { APPIMAGE, APPDIR } = o.env
  if (o.platform !== 'linux' || !o.isPackaged || !APPIMAGE || !APPDIR) return null
  const real = (p: string): Promise<string | null> => fs.realpath(p).catch(() => null)
  const [dir, program] = await Promise.all([real(APPDIR), real(o.execPath)])
  return dir && program?.startsWith(dir + path.sep) ? APPIMAGE : null
}

export interface LinuxEntryDeps {
  home: string
  /** The running HML's AppImage. */
  appImage: string
  exists(p: string): Promise<boolean>
}

const readIfThere = (file: string): Promise<string | null> =>
  fs.readFile(file, 'utf8').catch((e: NodeJS.ErrnoException) => {
    if (e.code === 'ENOENT') return null
    throw e
  })

/** The program an nxm entry starts; null unless the text is exactly what linuxDesktopEntry wrote. */
function nxmProgram(text: string): string | null {
  const quoted = /^Exec="(.*)" %u$/m.exec(text)?.[1]
  if (quoted === undefined) return null
  // linuxDesktopEntry's escapes, undone in reverse order.
  const program = quoted.replace(/%%/g, '%').replace(/\\\\/g, '\\').replace(/\\(.)/g, '$1')
  return linuxDesktopEntry(program) === text ? program : null
}

const linuxShim = (home: string, program: string): ShimTarget => ({
  platform: 'linux',
  home,
  command: [program],
  pathEnv: ''
})

/** The program the `hml` command starts; null unless the text is exactly what shimContents wrote. */
function shimProgram(home: string, text: string): string | null {
  const quoted = /^exec '(.*)' --cli "\$@"$/m.exec(text)?.[1]
  if (quoted === undefined) return null
  const program = quoted.replace(/'\\''/g, "'")
  return shimContents(linuxShim(home, program)) === text ? program : null
}

/**
 * Rewrites HML's own nxm entry and `hml` command when the file they start is gone: an update can
 * give the AppImage a new name. Files HML didn't write, or the user changed, stay as they are.
 */
export async function repairLinuxEntries(
  d: LinuxEntryDeps
): Promise<{ nxm: boolean; shim: boolean }> {
  const target = linuxShim(d.home, d.appImage)
  const repair = async (
    file: string,
    programOf: (text: string) => string | null,
    rewrite: () => Promise<unknown>
  ): Promise<boolean> => {
    const text = await readIfThere(file)
    const program = text === null ? null : programOf(text)
    if (program === null || (await d.exists(program))) return false
    await rewrite()
    return true
  }
  const nxmFile = nxmDesktopFile(d.home)
  // One that fails doesn't stop the other.
  const [nxm, shim] = await Promise.allSettled([
    repair(nxmFile, nxmProgram, () => fs.writeFile(nxmFile, linuxDesktopEntry(d.appImage))),
    repair(
      shimFile(target),
      (text) => shimProgram(d.home, text),
      () => installShim(target)
    )
  ])
  if (nxm.status === 'rejected') throw nxm.reason
  if (shim.status === 'rejected') throw shim.reason
  return { nxm: nxm.value, shim: shim.value }
}
