import { realpathSync } from 'node:fs'
import path from 'node:path'
import { shimContents, shimFile, type ShimTarget } from './cli/shim'
import { readEntrySync, writeEntrySync } from './entryFile'
import { linuxDesktopEntry, nxmDesktopFile } from './nexus/nxm'

/** True on KarUI; false on Electron. */
export function isKarui(versions: NodeJS.ProcessVersions): boolean {
  return versions.karui !== undefined
}

/**
 * The AppImage this installed HML runs from, or null. Whatever an AppImage starts (a terminal, an
 * editor) inherits its APPIMAGE and APPDIR, so they are HML's only if its program is inside APPDIR.
 */
export function runningAppImage(o: {
  platform: NodeJS.Platform
  isPackaged: boolean
  env: NodeJS.ProcessEnv
  execPath: string
}): string | null {
  const { APPIMAGE, APPDIR } = o.env
  if (o.platform !== 'linux' || !o.isPackaged || !APPIMAGE || !APPDIR) return null
  try {
    return realpathSync(o.execPath).startsWith(realpathSync(APPDIR) + path.sep) ? APPIMAGE : null
  } catch {
    return null
  }
}

export interface LinuxEntryDeps {
  home: string
  /** The running HML's AppImage. */
  appImage: string
  exists(p: string): boolean
}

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

/** The program of the installed `hml` command, or null if there is none that HML wrote. */
export function installedCommand(home: string): string | null {
  try {
    const text = readEntrySync(shimFile(linuxShim(home, '')))
    return text === null ? null : shimProgram(home, text)
  } catch {
    return null
  }
}

/**
 * Rewrites HML's own nxm entry and `hml` command when the file they start is gone: an update can
 * give the AppImage a new name. Files HML didn't write, or the user changed, stay as they are.
 * Synchronous: HML quits right after an update moved the file.
 */
export function repairLinuxEntries(d: LinuxEntryDeps): { nxm: boolean; shim: boolean } {
  const errors: unknown[] = []
  const repair = (
    file: string,
    programOf: (text: string) => string | null,
    text: string,
    mode?: number
  ): boolean => {
    try {
      const now = readEntrySync(file)
      const program = now === null ? null : programOf(now)
      if (program === null || d.exists(program)) return false
      writeEntrySync(file, text, mode)
      return true
    } catch (e) {
      // One that fails doesn't stop the other.
      errors.push(e)
      return false
    }
  }
  const target = linuxShim(d.home, d.appImage)
  const done = {
    nxm: repair(nxmDesktopFile(d.home), nxmProgram, linuxDesktopEntry(d.appImage)),
    shim: repair(shimFile(target), (text) => shimProgram(d.home, text), shimContents(target), 0o755)
  }
  if (errors.length) throw errors[0]
  return done
}
