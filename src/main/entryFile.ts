import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

// Small files HML keeps outside its own folders: its `hml` command and its nxm:// desktop entry.
// Anything can be in their place, such as the user's own link to the AppImage. The work is synchronous,
// as some of it is done while HML quits.

/** Far more than HML writes in one. */
const MAX_BYTES = 8 * 1024

/** What `fn` returns, or null if there is no such file. */
function orMissing<T>(fn: () => T): T | null {
  try {
    return fn()
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw e
  }
}

/** Where the link `file` leads; null if it isn't one. */
function linkTarget(file: string): string | null {
  try {
    return fs.readlinkSync(file)
  } catch {
    return null
  }
}

/** The entry's text; null if there is none, and empty if it can't be one of HML's. */
export function readEntrySync(file: string): string | null {
  const st = orMissing(() => fs.statSync(file))
  if (st === null) return null
  // Not even opened: a pipe would block, and an AppImage is over 100 MB.
  if (!st.isFile() || st.size > MAX_BYTES) return ''
  return orMissing(() => fs.readFileSync(file, 'utf8'))
}

/**
 * Replaces the entry in one step, or creates it, so a crash never leaves half of one. A symlink
 * stays, and the file it leads to is replaced. The file gets `mode` if given, else keeps its own.
 */
export function writeEntrySync(file: string, text: string, mode?: number): void {
  const real = orMissing(() => fs.realpathSync(file))
  if (real === null) {
    // A link to a file that isn't there yet.
    const link = linkTarget(file)
    if (link !== null) {
      // Relative to where the link really is; the folders above it can be links too.
      const dir = fs.realpathSync(path.dirname(file))
      return writeEntrySync(path.resolve(dir, link), text, mode)
    }
  } else {
    const st = fs.statSync(real)
    if (!st.isFile() || st.size > MAX_BYTES) {
      throw new Error(`${file} isn't one HML wrote, so it was left alone.`)
    }
    // A rename would replace a read-only file too.
    fs.accessSync(real, fs.constants.W_OK)
    mode ??= st.mode & 0o777
  }
  const target = real ?? file
  const tmp = `${target}.${randomUUID()}.tmp`
  try {
    const fd = fs.openSync(tmp, 'wx')
    try {
      fs.writeFileSync(fd, text, 'utf8')
      if (mode !== undefined) fs.fchmodSync(fd, mode)
      fs.fsyncSync(fd)
    } finally {
      fs.closeSync(fd)
    }
    fs.renameSync(tmp, target)
  } catch (e) {
    fs.rmSync(tmp, { force: true })
    throw e
  }
}

export const readEntry = async (file: string): Promise<string | null> => readEntrySync(file)

export const writeEntry = async (file: string, text: string, mode?: number): Promise<void> =>
  writeEntrySync(file, text, mode)
