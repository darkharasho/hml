import { statfsSync, statSync } from 'node:fs'
import path from 'node:path'

/** What is left free besides the update: other programs write too. */
export const INSTALL_MARGIN = 32_000_000

/** The parts of `node:fs` that tell where a file is and how much room there is. */
export interface DiskPort {
  stat(p: string): { dev: number; size: number }
  statfs(p: string): { bavail: number; bsize: number; frsize?: number; blocks: number }
}

const realDisk: DiskPort = { stat: (p) => statSync(p), statfs: (p) => statfsSync(p) }

/**
 * Why the downloaded update `file` can't replace the AppImage HML runs from, or null. On Linux
 * electron-updater deletes the AppImage and then moves the update there with `mv`. From another file
 * system that is a copy, and one that doesn't fit leaves no working HML. The space of the old
 * AppImage doesn't count: while HML runs, deleting it frees nothing.
 */
export function installProblem(
  o: { platform: NodeJS.Platform; appImage: string | undefined; file: string },
  disk: DiskPort = realDisk
): string | null {
  if (o.platform !== 'linux' || !o.appImage) return null
  const folder = path.dirname(o.appImage)
  try {
    const update = disk.stat(o.file)
    if (update.dev === disk.stat(folder).dev) return null
    const { bavail, bsize, frsize, blocks } = disk.statfs(folder)
    // Some network file systems don't say.
    if (!blocks) return null
    // Free space is counted in fragments, which can be smaller than blocks.
    const missing = update.size + INSTALL_MARGIN - bavail * (frsize ?? bsize)
    if (missing <= 0) return null
    const size = `${Math.ceil(missing / 1_000_000)} MB`
    return `There isn't enough space in ${folder} to install the update. Free up ${size} and try again.`
  } catch {
    return null
  }
}
