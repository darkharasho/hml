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

/** Checks them with every file `Valid`, but for the names in `statuses`. */
const verify = (statuses: Record<string, string> = {}): { lines: string[]; ok: boolean } =>
  verifySignatures(path.join(root, 'release'), {
    sevenZip: path7za,
    statusOf: (file) => statuses[path.basename(file)] ?? 'Valid'
  })

describe('verifySignatures', () => {
  it('checks each installer and the programs in it', () => {
    installer('latest', 'hml-1.13.0-setup.exe', ELECTRON)
    installer('karui', 'hml-karui-1.13.0-setup.exe', KARUI)
    expect(verify()).toEqual({
      ok: true,
      lines: [
        'hml-karui-1.13.0-setup.exe: Valid',
        'hml-karui-1.13.0-setup.exe, hml.exe: Valid',
        'hml-karui-1.13.0-setup.exe, hml-rescue.exe: Valid',
        'hml-1.13.0-setup.exe: Valid',
        'hml-1.13.0-setup.exe, hml.exe: Valid'
      ]
    })
  })

  it.each(['hml-karui-1.13.0-setup.exe', 'hml.exe', 'hml-rescue.exe'])(
    'fails when %s is not signed',
    (name) => {
      installer('karui', 'hml-karui-1.13.0-setup.exe', KARUI)
      const { ok, lines } = verify({ [name]: 'NotSigned' })
      expect(ok).toBe(false)
      expect(lines.filter((line) => line.endsWith(': NotSigned'))).toHaveLength(1)
    }
  )

  it('fails when a KarUI build has no rescue program', () => {
    installer('karui', 'hml-karui-1.13.0-setup.exe', ['hml.exe', 'resources/app/package.json'])
    expect(verify()).toMatchObject({
      ok: false,
      lines: expect.arrayContaining(['hml-karui-1.13.0-setup.exe, hml-rescue.exe: missing'])
    })
  })

  it('fails when there is no installer at all', () => {
    mkdirSync(path.join(root, 'release'))
    expect(() => verify()).toThrow(/no installer/)
  })

  it("fails when an installer can't be opened", () => {
    installer('karui', 'hml-karui-1.13.0-setup.exe', KARUI)
    writeFileSync(path.join(root, 'release/karui/hml-karui-1.13.0-setup.exe'), 'MZ')
    expect(() => verify()).toThrow(/hml-karui-1\.13\.0-setup\.exe can't be unpacked/)
  })
})
