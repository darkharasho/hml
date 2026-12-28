import { execFileSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { path7za } from '7zip-bin'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { verifySignatures } from '../../scripts/verifySignatures.mjs'

let root: string
beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'hml-signed-'))
  if (process.platform !== 'win32') chmodSync(path7za, 0o755)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const ELECTRON = ['hml.exe', 'resources/app.asar', 'resources/elevate.exe']
const KARUI = ['hml.exe', 'hml-rescue.exe', 'resources/app/package.json']

/** An installer laid out like electron-builder's: the app is in an archive inside it. */
function installer(channel: string, name: string, files: string[]): void {
  const app = mkdtempSync(path.join(root, 'app-'))
  for (const file of files) {
    mkdirSync(path.dirname(path.join(app, file)), { recursive: true })
    writeFileSync(path.join(app, file), file)
  }
  const plugins = path.join(mkdtempSync(path.join(root, 'nsis-')), '$PLUGINSDIR')
  const add = (archive: string, cwd: string): void =>
    void execFileSync(path7za, ['a', '-t7z', archive, '.'], { cwd, stdio: 'ignore' })
  add(path.join(plugins, 'app-64.7z'), app)
  const dir = path.join(root, 'release', channel)
  mkdirSync(dir, { recursive: true })
  add(path.join(dir, name), path.dirname(plugins))
}

const BETA = [
  { channel: 'latest', engine: 'electron' },
  { channel: 'karui', engine: 'karui' },
  { channel: 'electron', engine: 'electron' }
]
const LATEST = 'hml-1.13.0-setup.exe'
const KARUI_EXE = 'hml-karui-1.13.0-setup.exe'
const ELECTRON_EXE = 'hml-electron-1.13.0-setup.exe'

function beta(karuiFiles = KARUI): void {
  installer('latest', LATEST, ELECTRON)
  installer('karui', KARUI_EXE, karuiFiles)
  installer('electron', ELECTRON_EXE, ELECTRON)
}

/** Checks the beta's three installers with every file `Valid`, but for the names in `statuses`. */
const verify = (statuses: Record<string, string> = {}): { lines: string[]; ok: boolean } =>
  verifySignatures(path.join(root, 'release'), BETA, {
    sevenZip: path7za,
    statusOf: (file) => statuses[path.basename(file)] ?? 'Valid'
  })

describe('verifySignatures', () => {
  it('checks each planned installer and the programs in it', () => {
    beta()
    expect(verify()).toEqual({
      ok: true,
      lines: [
        `${LATEST}: Valid`,
        `${LATEST}, hml.exe: Valid`,
        `${KARUI_EXE}: Valid`,
        `${KARUI_EXE}, hml.exe: Valid`,
        `${KARUI_EXE}, hml-rescue.exe: Valid`,
        `${ELECTRON_EXE}: Valid`,
        `${ELECTRON_EXE}, hml.exe: Valid`
      ]
    })
  })

  it.each([
    [KARUI_EXE, 1],
    ['hml.exe', 3],
    ['hml-rescue.exe', 1]
  ])('fails when %s is not signed', (name, times) => {
    beta()
    const { ok, lines } = verify({ [name]: 'NotSigned' })
    expect(ok).toBe(false)
    expect(lines.filter((line) => line.endsWith(': NotSigned'))).toHaveLength(times)
  })

  it.each([
    ['no rescue program', ['hml.exe', 'resources/app/package.json']],
    ['no hml.exe', ['hml-rescue.exe', 'resources/app/package.json']]
  ])('fails when a KarUI build has %s', (_what, files) => {
    beta(files)
    const { ok, lines } = verify()
    expect(ok).toBe(false)
    expect(lines.filter((line) => line.endsWith('.exe: missing'))).toHaveLength(1)
  })

  it('fails when a channel has the other engine than planned', () => {
    beta(ELECTRON)
    expect(verify()).toMatchObject({
      ok: false,
      lines: expect.arrayContaining([`${KARUI_EXE}: an electron build, not the planned karui one`])
    })
    rmSync(path.join(root, 'release'), { recursive: true })
    beta()
    rmSync(path.join(root, 'release/latest'), { recursive: true })
    installer('latest', LATEST, KARUI)
    expect(verify()).toMatchObject({
      ok: false,
      lines: expect.arrayContaining([`${LATEST}: a karui build, not the planned electron one`])
    })
  })

  it('fails when a channel has no installer, or two', () => {
    installer('latest', LATEST, ELECTRON)
    installer('karui', KARUI_EXE, KARUI)
    expect(() => verify()).toThrow('electron has 0 installers, not 1')
    installer('electron', ELECTRON_EXE, ELECTRON)
    installer('electron', 'hml-electron-1.12.3-setup.exe', ELECTRON)
    expect(() => verify()).toThrow('electron has 2 installers, not 1')
  })

  it('fails when there is an installer nobody planned', () => {
    beta()
    installer('beta', 'hml-beta-1.13.0-setup.exe', KARUI)
    expect(() => verify()).toThrow('hml-beta-1.13.0-setup.exe')
  })

  it("fails when an installer can't be opened", () => {
    beta()
    writeFileSync(path.join(root, 'release/karui', KARUI_EXE), 'MZ')
    expect(() => verify()).toThrow(`${KARUI_EXE} can't be unpacked`)
  })
})
