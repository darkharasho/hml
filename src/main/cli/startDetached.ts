import { spawn } from 'node:child_process'

export interface StartDeps {
  spawn: typeof spawn
  warn(message: string): void
}

/** Starts a program that outlives this one. Resolves once it runs, or was found not to. */
function startDetached([program, ...args]: string[], d: StartDeps): Promise<void> {
  return new Promise((done) => {
    const failed = (e: unknown): void => {
      d.warn(`hml: HML could not be opened: ${e instanceof Error ? e.message : e}`)
      done()
    }
    try {
      // Without this process's output, whose reader would wait until HML closes.
      const child = d.spawn(program, args, { detached: true, stdio: 'ignore' })
      child.once('spawn', done)
      child.once('error', failed)
      child.unref()
    } catch (e) {
      // Node throws what is neither ENOENT nor EACCES, such as ETXTBSY.
      failed(e)
    }
  })
}

/** Starts every one of `commands`. Never fails: what can't be started is only told. */
export async function startAllDetached(
  commands: string[][],
  d: StartDeps = { spawn, warn: (m) => console.warn(m) }
): Promise<void> {
  await Promise.all(commands.map((command) => startDetached(command, d)))
}
