import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { dump } from 'js-yaml'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { checkUpdateFiles } from '../../scripts/checkUpdateFiles.mjs'

let dir: string
beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'hml-draft-'))
  for (const channel of ['', '-karui', '-electron']) {
    const yml = channel.slice(1) || 'latest'
    build(`${yml}-linux.yml`, `hml${channel}-1.13.0.AppImage`)
    build(`${yml}.yml`, `hml${channel}-1.13.0-setup.exe`)
    writeFileSync(path.join(dir, `hml${channel}-1.13.0-setup.exe.blockmap`), 'blocks')
  }
  buildMac()
  for (const name of MAC.filter((n) => n.endsWith('.zip'))) {
    writeFileSync(path.join(dir, `${name}.blockmap`), 'blocks')
  }
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

/** Writes an update file as electron-builder does, and the file it names. */
function build(yml: string, name: string, over: Record<string, unknown> = {}): void {
  const data = `contents of ${name}`
  writeFileSync(path.join(dir, name), data)
  const sha512 = createHash('sha512').update(data).digest('base64')
  const files = [{ url: name, sha512, size: data.length, ...over }]
  const text = dump({ version: '1.13.0', files, path: name, sha512, releaseDate: '2026-12-27' })
  writeFileSync(path.join(dir, yml), text)
}

/** What the mac build uploads, in the order its update file has them. */
const MAC = ['x64.zip', 'arm64.zip', 'x64.dmg', 'arm64.dmg'].map((end) => `hml-1.13.0-mac-${end}`)

/** Writes latest-mac.yml, which names every mac file, and the files. */
function buildMac(names: string[] = MAC): void {
  const files = names.map((url) => {
    const data = `contents of ${url}`
    writeFileSync(path.join(dir, url), data)
    return { url, sha512: createHash('sha512').update(data).digest('base64'), size: data.length }
  })
  writeFileSync(path.join(dir, 'latest-mac.yml'), dump({ version: '1.13.0', files }))
}

const check = (): Promise<string[]> => checkUpdateFiles(dir, '1.13.0')

describe('checkUpdateFiles', () => {
  it('finds nothing wrong with a complete draft', async () => {
    expect(await check()).toEqual([])
  })

  it.each([
    'latest-linux.yml',
    'karui-linux.yml',
    'electron-linux.yml',
    'latest.yml',
    'karui.yml',
    'electron.yml',
    'hml-electron-1.13.0.AppImage',
    'hml-karui-1.13.0-setup.exe',
    'hml-1.13.0-setup.exe.blockmap',
    'latest-mac.yml',
    ...MAC,
    'hml-1.13.0-mac-x64.zip.blockmap',
    'hml-1.13.0-mac-arm64.zip.blockmap'
  ])('reports a missing %s', async (name) => {
    rmSync(path.join(dir, name))
    const problems = await check()
    expect(problems).toHaveLength(1)
    expect(problems[0]).toMatch(new RegExp(`${name.replaceAll('.', '\\.')} is missing`))
  })

  it('reports a file cut off on its way', async () => {
    writeFileSync(path.join(dir, 'hml-karui-1.13.0.AppImage'), 'cont')
    expect(await check()).toEqual([
      'karui-linux.yml: hml-karui-1.13.0.AppImage has 4 bytes, not 37'
    ])
  })

  it('reports a file of the right size with other contents', async () => {
    const name = 'hml-electron-1.13.0-setup.exe'
    writeFileSync(path.join(dir, name), 'x'.repeat(`contents of ${name}`.length))
    expect(await check()).toEqual([`electron.yml: ${name} has another SHA-512`])
  })

  it('reports an update file of another version', async () => {
    const yml = dump({ version: '1.12.3', files: [] })
    writeFileSync(path.join(dir, 'latest.yml'), yml)
    expect(await check()).toEqual([
      'latest.yml is for version 1.12.3, not 1.13.0',
      'latest.yml names no file'
    ])
  })

  it('reports an update file without a size or a checksum', async () => {
    build('latest-linux.yml', 'hml-1.13.0.AppImage', { size: undefined })
    build('electron-linux.yml', 'hml-electron-1.13.0.AppImage', { sha512: undefined })
    expect(await check()).toEqual([
      'latest-linux.yml gives no size for hml-1.13.0.AppImage',
      'electron-linux.yml gives no SHA-512 for hml-electron-1.13.0.AppImage'
    ])
  })

  it.each([
    // Another channel's: the file is whole, but people would change engine.
    ['karui.yml', 'hml-electron-1.13.0-setup.exe', 'hml-karui-1.13.0-setup.exe'],
    ['electron-linux.yml', 'hml-1.13.0.AppImage', 'hml-electron-1.13.0.AppImage'],
    ['karui.yml', 'hml-karui-1.13.0.AppImage', 'hml-karui-1.13.0-setup.exe'],
    ['latest.yml', 'hml-1.12.3-setup.exe', 'hml-1.13.0-setup.exe'],
    ['karui-linux.yml', '../hml.AppImage', 'hml-karui-1.13.0.AppImage']
  ])('reports %s naming %s', async (yml, name, right) => {
    build(yml, 'other', { url: name })
    expect(await check()).toEqual([`${yml} names "${name}", not ${right}`])
  })

  it('reports a mac file the update file leaves out, though it is there', async () => {
    buildMac(MAC.slice(0, 3))
    expect(await check()).toEqual(['latest-mac.yml does not name hml-1.13.0-mac-arm64.dmg'])
  })

  it('reports a mac update file naming a file that is not of this release', async () => {
    buildMac([...MAC, 'hml-1.12.3-mac-x64.zip'])
    expect(await check()).toEqual([
      'latest-mac.yml names "hml-1.12.3-mac-x64.zip", which is no mac file of 1.13.0'
    ])
  })

  it('reports a mac file of the right size with other contents', async () => {
    const name = 'hml-1.13.0-mac-arm64.dmg'
    writeFileSync(path.join(dir, name), 'x'.repeat(`contents of ${name}`.length))
    expect(await check()).toEqual([`latest-mac.yml: ${name} has another SHA-512`])
  })

  it('reports a file that is not YAML', async () => {
    writeFileSync(path.join(dir, 'electron.yml'), 'a: 1\n{')
    const problems = await check()
    expect(problems).toHaveLength(1)
    expect(problems[0]).toMatch(/^electron\.yml can't be read: /)
  })
})
