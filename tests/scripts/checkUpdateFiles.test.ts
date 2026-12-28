import { createHash } from 'node:crypto'
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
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
    'hml-1.13.0-setup.exe.blockmap'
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
      'latest.yml names no .exe'
    ])
  })

  it('reports an update file that names the wrong kind of file, no size or no checksum', async () => {
    build('karui.yml', 'hml-karui-1.13.0.AppImage')
    build('latest-linux.yml', 'hml-1.13.0.AppImage', { size: undefined })
    build('electron-linux.yml', 'hml-electron-1.13.0.AppImage', { sha512: undefined })
    expect(await check()).toEqual([
      'latest-linux.yml gives no size for hml-1.13.0.AppImage',
      'karui.yml names no .exe',
      'electron-linux.yml gives no SHA-512 for hml-electron-1.13.0.AppImage'
    ])
  })

  it('reports two update files that name the same file: one channel would get the other engine', async () => {
    build('karui-linux.yml', 'hml-1.13.0.AppImage')
    expect(await check()).toEqual([
      'latest-linux.yml and karui-linux.yml both name hml-1.13.0.AppImage'
    ])
  })

  it('reports a name with a folder in it and a file that is not YAML', async () => {
    build('karui-linux.yml', 'hml-karui-1.13.0.AppImage', { url: '../hml.AppImage' })
    appendFileSync(path.join(dir, 'electron.yml'), '\n{')
    const problems = await check()
    expect(problems[0]).toBe(
      'karui-linux.yml names "../hml.AppImage", which is not a plain file name'
    )
    expect(problems[1]).toMatch(/^electron\.yml can't be read: /)
    expect(problems).toHaveLength(2)
  })
})
