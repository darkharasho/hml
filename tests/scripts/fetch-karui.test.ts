import { execFileSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { createServer, type RequestListener, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { fetchKarui, type FetchOptions, type KaruiConfig } from '../../scripts/fetch-karui.mjs'

const NAME = 'karui-0.4.0-linux.tar.gz'

let dir: string
let out: string
let archive: Buffer
let server: Server | undefined
let asked: string[]

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'hml-karui-'))
  out = path.join(dir, 'karui')
  mkdirSync(path.join(dir, 'tree', 'host'), { recursive: true })
  writeFileSync(path.join(dir, 'tree', 'host', 'karui'), 'the host')
  execFileSync('tar', ['-czf', NAME, '-C', 'tree', '.'], { cwd: dir })
  archive = readFileSync(path.join(dir, NAME))
  asked = []
})
afterEach(async () => {
  await new Promise((done) => (server ? server.close(done) : done(undefined)))
  server = undefined
  rmSync(dir, { recursive: true, force: true })
})

const sha256 = (data: Buffer): string => createHash('sha256').update(data).digest('hex')

const config = (over: Partial<KaruiConfig> = {}): KaruiConfig => ({
  version: '0.4.0',
  sha256: { linux: sha256(archive), win: sha256(archive) },
  defaultEngine: 'electron',
  karuiChannelEngine: 'karui',
  ...over
})

/** Fetches with every https address answered by a local server; `asked` gets the addresses. */
async function run(answer: RequestListener, options: Partial<FetchOptions> = {}): Promise<void> {
  server = createServer(answer)
  await new Promise<void>((done) => server!.listen(0, '127.0.0.1', done))
  const { port } = server.address() as AddressInfo
  await fetchKarui({
    config: config(),
    platform: 'linux',
    out,
    fetch: (url, init) => {
      asked.push(String(url))
      return fetch(`http://127.0.0.1:${port}${new URL(String(url)).pathname}`, init)
    },
    ...options
  })
}

const serve: RequestListener = (_req, res) => void res.end(archive)

/** Neither the download nor anything from it is left. */
const expectNothingLeft = (): void => expect(readdirSync(dir).sort()).toEqual([NAME, 'tree'])

describe('fetchKarui', () => {
  it('unpacks the pinned archive of the KarUI release', async () => {
    await run(serve)
    expect(asked).toEqual([`https://github.com/darkharasho/karui/releases/download/v0.4.0/${NAME}`])
    expect(readFileSync(path.join(out, 'host', 'karui'), 'utf8')).toBe('the host')
    expect(readdirSync(dir).sort()).toEqual(['karui', NAME, 'tree'])
  })

  it('refuses and deletes a file whose SHA-256 is not the pinned one', async () => {
    const other = Buffer.concat([archive, Buffer.from('x')])
    await expect(run((_req, res) => void res.end(other))).rejects.toThrow(
      new RegExp(`${NAME}.*${sha256(other)}.*${sha256(archive)}`)
    )
    expectNothingLeft()
  })

  it.each([
    ['linux', ['linux', 'win']],
    ['win', ['linux', 'win']],
    // The release needs both, and a test build's archive is in no release.
    ['linux', ['win']],
    ['win', ['linux']]
  ] as const)(
    'on %s, refuses to download while the sha256 of %j is all zeros',
    async (platform, unpinned) => {
      const pins = { linux: sha256(archive), win: sha256(archive) }
      for (const name of unpinned) pins[name] = '0'.repeat(64)
      await expect(run(serve, { platform, config: config({ sha256: pins }) })).rejects.toThrow(
        new RegExp(`no KarUI release is pinned yet .*sha256\\.${unpinned[0]}`)
      )
      expect(asked).toEqual([])
      expectNothingLeft()
    }
  )

  it('takes a local archive by its own pin, whatever the other one is', async () => {
    const pins = { linux: '0'.repeat(64), win: sha256(archive) }
    const archived = { archive: path.join(dir, NAME), config: config({ sha256: pins }) }
    await run(serve, { ...archived, platform: 'win' })
    expect(readFileSync(path.join(out, 'host', 'karui'), 'utf8')).toBe('the host')
    await new Promise((done) => server!.close(done))
    rmSync(out, { recursive: true })
    await expect(run(serve, archived)).rejects.toThrow(/no KarUI release is pinned yet/)
    expect(asked).toEqual([])
  })

  it.each([
    ['a sha256 that is cut off', { sha256: { linux: 'abc', win: 'abc' } }, /sha256\.linux/],
    ['a version that is not one', { version: '../1.0.0' }, /version/]
  ])('refuses %s', async (_what, wrong, message) => {
    await expect(run(serve, { config: config(wrong) })).rejects.toThrow(message)
    expect(asked).toEqual([])
  })

  it('follows redirects, over https only', async () => {
    const redirect =
      (to: string): RequestListener =>
      (req, res) => {
        if (req.url === '/file') return void res.end(archive)
        res.writeHead(302, { location: to }).end()
      }
    await run(redirect('https://files.example/file'))
    expect(asked[1]).toBe('https://files.example/file')
    await new Promise((done) => server!.close(done))
    rmSync(out, { recursive: true })

    asked = []
    await expect(run(redirect('http://files.example/file'))).rejects.toThrow(/not an https address/)
    expect(asked).toHaveLength(1)
    expectNothingLeft()
  })

  it('stops a download that is too large, whatever its headers say', async () => {
    let sent = 0
    const endless: RequestListener = (_req, res) => {
      const more = (): void => {
        while (!res.destroyed && res.write(Buffer.alloc(65536))) sent += 65536
      }
      res.on('drain', more)
      more()
    }
    await expect(run(endless, { maxBytes: 100_000 })).rejects.toThrow(/larger than 100000 bytes/)
    expect(sent).toBeLessThan(50_000_000)
    expectNothingLeft()
  })

  it('reports a missing release', async () => {
    await expect(run((_req, res) => void res.writeHead(404).end())).rejects.toThrow(/answered 404/)
    expectNothingLeft()
  })

  it('checks a local archive against the same pin and leaves it there', async () => {
    const local = path.join(dir, NAME)
    await run(serve, { archive: local })
    expect(existsSync(path.join(out, 'host', 'karui'))).toBe(true)
    rmSync(out, { recursive: true })
    await new Promise((done) => server!.close(done))

    writeFileSync(local, 'something else')
    await expect(run(serve, { archive: local })).rejects.toThrow(/sha256/i)
    expect(asked).toEqual([])
    expectNothingLeft()
  })

  it("leaves no partial folder when the archive can't be unpacked", async () => {
    // Cut off, but pinned like that: tar unpacks its start and then fails.
    writeFileSync(path.join(dir, 'tree', 'host', 'karui'), randomBytes(1_000_000))
    execFileSync('tar', ['-czf', NAME, '-C', 'tree', '.'], { cwd: dir })
    archive = readFileSync(path.join(dir, NAME)).subarray(0, 500_000)
    await expect(run(serve)).rejects.toThrow(/tar/)
    expectNothingLeft()
  })

  it('leaves an existing folder alone', async () => {
    mkdirSync(out)
    await expect(run(serve)).rejects.toThrow(/already exists/)
    expect(asked).toEqual([])
  })
})

describe('karui.json', () => {
  it('has the settings and both platforms', () => {
    const file = JSON.parse(readFileSync(path.join(__dirname, '../../karui.json'), 'utf8'))
    expect(file).toEqual({
      version: expect.stringMatching(/^\d+\.\d+\.\d+$/),
      sha256: {
        linux: expect.stringMatching(/^[0-9a-f]{64}$/),
        win: expect.stringMatching(/^[0-9a-f]{64}$/)
      },
      ciRun: expect.any(Number),
      defaultEngine: expect.stringMatching(/^(karui|electron)$/),
      karuiChannelEngine: expect.stringMatching(/^(karui|electron)$/)
    })
  })
})
