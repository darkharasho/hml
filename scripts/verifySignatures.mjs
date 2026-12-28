import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

// Checks that every Windows installer of a release is signed, and so are the programs it installs.
// It says only each file's name and status: the workflow's log is public, and a signature's
// subject is a person's name.

/** Windows' verdict on a file's signature, "Valid" if it is good. */
function authenticodeStatus(file) {
  // The path goes through the environment, so nothing in it is read as PowerShell.
  const command = '(Get-AuthenticodeSignature -LiteralPath $env:HML_SIGNED_FILE).Status.ToString()'
  const run = spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command', command], {
    encoding: 'utf8',
    env: { ...process.env, HML_SIGNED_FILE: file }
  })
  return (run.status === 0 && run.stdout.trim()) || 'could not be checked'
}

/**
 * Checks the installers in `dir`'s folders. Returns a line per file, and whether all are `Valid`.
 * 7-Zip has to be the full one (`7z`), which reads NSIS installers.
 */
export function verifySignatures(dir, { sevenZip = '7z', statusOf = authenticodeStatus } = {}) {
  const installers = readdirSync(dir, { recursive: true }).filter((name) => name.endsWith('.exe'))
  if (installers.length === 0) throw new Error(`There is no installer in ${dir}.`)
  const lines = []
  let ok = true
  const report = (name, status) => {
    lines.push(`${name}: ${status}`)
    ok &&= status === 'Valid'
  }
  for (const installer of installers.sort()) {
    const name = path.basename(installer)
    report(name, statusOf(path.join(dir, installer)))
    const work = mkdtempSync(path.join(tmpdir(), 'hml-signatures-'))
    const unpack = (archive, ...files) =>
      execFileSync(sevenZip, ['e', '-y', `-o${work}`, archive, ...files], { stdio: 'ignore' })
    try {
      unpack(path.join(dir, installer), '-r', 'app-64.7z')
      unpack(path.join(work, 'app-64.7z'), 'hml.exe', 'hml-rescue.exe', 'resources/app.asar')
      // Only Electron's build has an app.asar, and only KarUI's a rescue program.
      const isElectron = existsSync(path.join(work, 'app.asar'))
      for (const program of isElectron ? ['hml.exe'] : ['hml.exe', 'hml-rescue.exe']) {
        const file = path.join(work, program)
        report(`${name}, ${program}`, existsSync(file) ? statusOf(file) : 'missing')
      }
    } catch (e) {
      throw new Error(`${name} can't be unpacked (${e.status ?? e.code}).`, { cause: e })
    } finally {
      rmSync(work, { recursive: true, force: true })
    }
  }
  return { lines, ok }
}

// `node scripts/verifySignatures.mjs <folder>`, on Windows
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { lines, ok } = verifySignatures(process.argv[2])
    for (const line of lines) console.log(line)
    if (!ok) throw new Error('Every file must be Valid.')
  } catch (e) {
    console.error(e.message)
    process.exit(1)
  }
}
