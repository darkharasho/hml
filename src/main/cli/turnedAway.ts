import path from 'node:path'
import { findNxmArg } from '../nexus/nxm'

/** A launched HML that handed itself over to an `hml` command. `data` is what it told of itself. */
export interface TurnedAway {
  argv: string[]
  data: unknown
}

export interface OwnCommand {
  /** The program and arguments that started the command itself. */
  own: string[]
  /** The program of the installed `hml` command, if there is one. */
  installed(): string | null
  isFile(p: string): boolean
}

/** What HML tells the instance that has the lock: the AppImage it runs from, if any. */
export const lockData = (appImage: string | null): { appImage?: string } =>
  appImage ? { appImage } : {}

/**
 * The commands that start HML after an `hml` command that ran without it. While such a command has
 * the lock, a launched HML hands itself over to it and exits, as if it were the app. Each link gets
 * a launch, as from a browser: one becomes HML and the others hand theirs over.
 *
 * An update can have removed the file the command runs from, so what was launched is started again.
 * Its path comes from another process, and an Electron HML can't pass it to a KarUI one.
 */
export function launchesAfterCli(turnedAway: TurnedAway[], o: OwnCommand): string[][] {
  if (!turnedAway.length) return []
  const usable = (p: unknown): p is string =>
    typeof p === 'string' && path.isAbsolute(p) && o.isFile(p)
  const told = ({ data }: TurnedAway): string | undefined => {
    const appImage = (data as { appImage?: unknown } | null | undefined)?.appImage
    return usable(appImage) ? appImage : undefined
  }
  const fallback = (): string[] => {
    const any = turnedAway.map(told).findLast((p) => p !== undefined)
    if (any) return [any]
    if (usable(o.own[0])) return o.own
    const installed = o.installed()
    return usable(installed) ? [installed] : o.own
  }
  const command = (launch: TurnedAway): string[] => {
    const appImage = told(launch)
    return appImage ? [appImage] : fallback()
  }
  const links = turnedAway.flatMap((launch) => {
    const link = findNxmArg(launch.argv)
    return link ? [[...command(launch), link]] : []
  })
  return links.length ? links : [fallback()]
}
