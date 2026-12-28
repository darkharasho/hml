import { promises as fs } from 'node:fs'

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
