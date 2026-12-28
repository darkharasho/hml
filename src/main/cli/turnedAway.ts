import { findNxmArg } from '../nexus/nxm'

/**
 * The commands that start HML after an `hml` command that ran without it. While such a command has
 * the lock, a launched HML hands its arguments (`turnedAway`) to it and exits, as if it were the
 * app. Each link gets a launch, as from a browser: one becomes HML and the others hand theirs over.
 */
export function launchesAfterCli(turnedAway: string[][], command: string[]): string[][] {
  if (!turnedAway.length) return []
  const links = turnedAway.map(findNxmArg).filter((link) => link !== null)
  return links.length ? links.map((link) => [...command, link]) : [command]
}
