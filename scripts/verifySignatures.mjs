import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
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

/** The one installer in `dir`'s folder for each planned channel; throws if there are others. */
function plannedInstallers(dir, plan) {
  const found = readdirSync(dir, { recursive: true }).filter((name) => name.endsWith('.exe'))
  const planned = plan.map(({ channel, engine }) => {
    const names = found.filter((name) => path.dirname(name) === channel)
    if (names.length !== 1) throw new Error(`${channel} has ${names.length} installers, not 1.`)
    return { file: names[0], engine }
  })
  const other = found.find((name) => !planned.some(({ file }) => file === name))
  if (other) throw new Error(`${path.basename(other)} belongs to no planned channel.`)
  return planned
}

/**
 * Checks the installers karui-release made in `dir` for `plan` (its planRelease's): each is there,
 * has the planned engine and is signed. Returns a line per file, and whether all are right.
 * 7-Zip has to be the full one (`7z`), which reads NSIS installers.
 */
export function verifySignatures(
  dir,
  plan,
  { sevenZip = '7z', statusOf = authenticodeStatus } = {}
) {
  const lines = []
  let ok = true
  const report = (name, status) => {
    lines.push(`${name}: ${status}`)
    ok &&= status === 'Valid'
  }
  for (const { file, engine } of plannedInstallers(dir, plan)) {
    const name = path.basename(file)
    report(name, statusOf(path.join(dir, file)))
    const work = mkdtempSync(path.join(tmpdir(), 'hml-signatures-'))
    const unpack = (archive, ...files) =>
      execFileSync(sevenZip, ['e', '-y', `-o${work}`, archive, ...files], { stdio: 'ignore' })
    try {
      unpack(path.join(dir, file), '-r', 'app-64.7z')
      unpack(path.join(work, 'app-64.7z'), 'hml.exe', 'hml-rescue.exe', 'resources/app.asar')
      // Only Electron's build has an app.asar.
      const actual = existsSync(path.join(work, 'app.asar')) ? 'electron' : 'karui'
      if (actual !== engine) {
        const article = actual === 'electron' ? 'an' : 'a'
        report(name, `${article} ${actual} build, not the planned ${engine} one`)
      }
      for (const program of engine === 'karui' ? ['hml.exe', 'hml-rescue.exe'] : ['hml.exe']) {
        const unpacked = path.join(work, program)
        report(`${name}, ${program}`, existsSync(unpacked) ? statusOf(unpacked) : 'missing')
      }
    } catch (e) {
      throw new Error(`${name} can't be unpacked (${e.status ?? e.code}).`, { cause: e })
    } finally {
      rmSync(work, { recursive: true, force: true })
    }
  }
  return { lines, ok }
}

// `node scripts/verifySignatures.mjs <karui-release's --out> <fetch-karui's --out>`, on Windows
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [dir, karui] = process.argv.slice(2)
    if (!dir || !karui)
      throw new Error('usage: verifySignatures.mjs <release folder> <KarUI folder>')
    // The plan the builds were made by.
    const release = path.resolve(karui, 'packages/packager/src/release.mjs')
    const { planRelease } = await import(pathToFileURL(release).href)
    const config = JSON.parse(readFileSync(new URL('../karui.json', import.meta.url), 'utf8'))
    const { lines, ok } = verifySignatures(dir, planRelease({ ...config, platform: 'win' }))
    for (const line of lines) console.log(line)
    if (!ok) throw new Error('Every file must be Valid, and every build as planned.')
  } catch (e) {
    console.error(e.message)
    process.exit(1)
  }
}
