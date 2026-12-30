import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  copyFileSync,
  createReadStream,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync
} from 'node:fs'
import { open } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

// Gets the KarUI build pinned in karui.json: the engine and the tool that packs HML with it
// (KarUI's packages/packager/README.md describes the archive). The release workflow runs what is
// inside next to the signing secrets, so nothing is unpacked before its sha256 is checked.

const RELEASES = 'https://github.com/darkharasho/karui/releases/download'
/** The archives are under 100 MB. */
const MAX_BYTES = 300 * 1024 * 1024
const MAX_REDIRECTS = 5
const TIMEOUT_MS = 10 * 60 * 1000

/**
 * The archive `config` (karui.json's contents) pins for a platform; throws if it pins none. For a
 * `download`, which only a release does, the other platform's has to be pinned too.
 */
function pinnedArchive({ version, sha256 }, platform, { download }) {
  if (platform !== 'linux' && platform !== 'win')
    throw new Error('The platform must be linux or win.')
  if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version)) {
    throw new Error("karui.json's version is not x.y.z.")
  }
  const pin = sha256?.[platform]
  if (!/^[0-9a-f]{64}$/.test(pin)) {
    throw new Error(`karui.json's sha256.${platform} is not a sha256 in lower-case hex.`)
  }
  const needed = download ? ['linux', 'win'] : [platform]
  const unpinned = needed.find((name) => /^0+$/.test(sha256[name]))
  if (unpinned) {
    throw new Error(
      `karui.json: no KarUI release is pinned yet (sha256.${unpinned} is all zeros), so nothing ` +
        'can be released. See "The KarUI build" in docs/RELEASING.md.'
    )
  }
  const name = `karui-${version}-${platform}.tar.gz`
  return { name, url: `${RELEASES}/v${version}/${name}`, sha256: pin }
}

/** Downloads `url` to a new file, over https all the way and up to `maxBytes`. */
async function download(url, file, { fetch, maxBytes }) {
  const signal = AbortSignal.timeout(TIMEOUT_MS)
  let response
  for (let hop = 0; ; hop++) {
    if (new URL(url).protocol !== 'https:') throw new Error(`${url} is not an https address.`)
    if (hop > MAX_REDIRECTS) throw new Error(`${url} was reached by too many redirects.`)
    response = await fetch(url, { redirect: 'manual', signal })
    const to = response.headers.get('location')
    if (response.status < 300 || response.status >= 400 || !to) break
    await response.body?.cancel()
    url = new URL(to, url).href
  }
  if (!response.ok || !response.body) {
    await response.body?.cancel()
    throw new Error(`${url} answered ${response.status}.`)
  }
  const handle = await open(file, 'wx')
  try {
    let bytes = 0
    for await (const chunk of response.body) {
      bytes += chunk.length
      if (bytes > maxBytes) throw new Error(`${url} is larger than ${maxBytes} bytes.`)
      await handle.writeFile(chunk)
    }
  } finally {
    await handle.close()
  }
}

async function sha256Of(file) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(file)) hash.update(chunk)
  return hash.digest('hex')
}

/**
 * Unpacks the archive `config` pins for `platform` into the new folder `out`: from its KarUI
 * release, or from the local file `archive`, which must have the same sha256.
 */
export async function fetchKarui({
  config,
  platform,
  out,
  archive,
  fetch = globalThis.fetch,
  maxBytes = MAX_BYTES
}) {
  const pinned = pinnedArchive(config, platform, { download: !archive })
  if (existsSync(out)) throw new Error(`${out} already exists.`)
  // What is checked is what is unpacked, so a local archive is copied first.
  const file = `${out}.download`
  mkdirSync(path.dirname(out), { recursive: true })
  rmSync(file, { force: true })
  try {
    if (archive) copyFileSync(archive, file)
    else await download(pinned.url, file, { fetch, maxBytes })
    const actual = await sha256Of(file)
    if (actual !== pinned.sha256) {
      throw new Error(`${pinned.name} has sha256 ${actual}, but karui.json pins ${pinned.sha256}.`)
    }
    mkdirSync(out)
    // From inside, with a relative name: GNU tar reads the C: of a Windows path as a host name.
    try {
      execFileSync('tar', ['-xzf', `../${path.basename(file)}`], { cwd: out, stdio: 'pipe' })
    } catch (e) {
      rmSync(out, { recursive: true, force: true })
      throw e
    }
  } finally {
    rmSync(file, { force: true })
  }
}

// `node scripts/fetch-karui.mjs --platform linux|win --out <new folder> [--archive <file>]`
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const text = { type: 'string' }
    const { values } = parseArgs({ options: { platform: text, out: text, archive: text } })
    if (!values.out) throw new Error('--out is missing.')
    const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
    const config = JSON.parse(readFileSync(path.join(root, 'karui.json'), 'utf8'))
    const out = path.resolve(values.out)
    await fetchKarui({ ...values, config, out })
    console.log(`KarUI ${config.version} for ${values.platform} is in ${out}`)
  } catch (e) {
    console.error(e.cause ? `${e.message}: ${e.cause.message}` : e.message)
    process.exit(1)
  }
}
