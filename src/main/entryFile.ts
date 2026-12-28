import { randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'

// Small files HML keeps outside its own folders: its `hml` command and its nxm:// desktop entry.
// Anything can be in their place, such as the user's own link to the AppImage.

/** Far more than HML writes in one. */
const MAX_BYTES = 8 * 1024

const nullIfMissing = (e: NodeJS.ErrnoException): null => {
  if (e.code === 'ENOENT') return null
  throw e
}

/** The entry's text; null if there is none, and empty if it can't be one of HML's. */
export async function readEntry(file: string): Promise<string | null> {
  const st = await fs.stat(file).catch(nullIfMissing)
  if (st === null) return null
  // Not even opened: a pipe would block, and an AppImage is over 100 MB.
  if (!st.isFile() || st.size > MAX_BYTES) return ''
  return fs.readFile(file, 'utf8').catch(nullIfMissing)
}

/**
 * Replaces the entry in one step, or creates it, so a crash never leaves half of one. A symlink
 * stays, and the file it leads to is replaced. The file gets `mode` if given, else keeps its own.
 */
export async function writeEntry(file: string, text: string, mode?: number): Promise<void> {
  const real = await fs.realpath(file).catch(nullIfMissing)
  if (real === null) {
    // A link to a file that isn't there yet.
    const link = await fs.readlink(file).catch(() => null)
    if (link !== null) {
      // Relative to where the link really is; the folders above it can be links too.
      const dir = await fs.realpath(path.dirname(file))
      return writeEntry(path.resolve(dir, link), text, mode)
    }
  } else {
    const st = await fs.stat(real)
    if (!st.isFile() || st.size > MAX_BYTES) {
      throw new Error(`${file} isn't one HML wrote, so it was left alone.`)
    }
    // A rename would replace a read-only file too.
    await fs.access(real, fs.constants.W_OK)
    mode ??= st.mode & 0o777
  }
  const target = real ?? file
  const tmp = `${target}.${randomUUID()}.tmp`
  try {
    const handle = await fs.open(tmp, 'wx')
    try {
      await handle.writeFile(text, 'utf8')
      if (mode !== undefined) await handle.chmod(mode)
      await handle.sync()
    } finally {
      await handle.close()
    }
    await fs.rename(tmp, target)
  } catch (e) {
    await fs.rm(tmp, { force: true })
    throw e
  }
}
