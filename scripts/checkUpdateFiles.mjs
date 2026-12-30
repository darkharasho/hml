import { createHash } from 'node:crypto'
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { load } from 'js-yaml'

// The check before a release can go public: the Linux and Windows update files of every channel and
// the mac one are in the draft, and so is every file they name, whole. Installed apps update from
// these, and KarUI's rescue program installs from the electron ones, so a gap leaves people without
// an update or without a working app.

const CHANNELS = ['latest', 'karui', 'electron']
const PLATFORMS = [
  { suffix: '-linux', ending: '.AppImage' },
  { suffix: '', ending: '-setup.exe' }
]

async function sha512Of(file) {
  const hash = createHash('sha512')
  for await (const chunk of createReadStream(file)) hash.update(chunk)
  return hash.digest('base64')
}

/** What is wrong with a file the update file `yml` names, or null if it is `name`, whole. */
async function problemWith(dir, { url, size, sha512 }, yml, name) {
  // Another channel's file could be whole too, but it can have the other engine.
  if (url !== name) return `${yml} names ${JSON.stringify(url)}, not ${name}`
  if (typeof size !== 'number') return `${yml} gives no size for ${name}`
  if (typeof sha512 !== 'string') return `${yml} gives no SHA-512 for ${name}`
  const file = path.join(dir, name)
  if (!existsSync(file)) return `${yml}: ${name} is missing`
  const actual = statSync(file).size
  if (actual !== size) return `${yml}: ${name} has ${actual} bytes, not ${size}`
  if ((await sha512Of(file)) !== sha512) return `${yml}: ${name} has another SHA-512`
  // Windows and mac updates download only what changed with it.
  if ((name.endsWith('.exe') || name.endsWith('.zip')) && !existsSync(`${file}.blockmap`)) {
    return `${yml}: ${name}.blockmap is missing`
  }
  return null
}

/** The files the update file `yml` names, or null if it can't be read; adds what is wrong. */
function filesNamed(dir, yml, version, problems) {
  if (!existsSync(path.join(dir, yml))) {
    problems.push(`${yml} is missing`)
    return null
  }
  let update
  try {
    update = load(readFileSync(path.join(dir, yml), 'utf8'))
  } catch (e) {
    problems.push(`${yml} can't be read: ${e.message}`)
    return null
  }
  if (update?.version !== version) {
    problems.push(`${yml} is for version ${update?.version}, not ${version}`)
  }
  const files = Array.isArray(update?.files) ? update.files : []
  if (files.length === 0) problems.push(`${yml} names no file`)
  return files.map((file) => file ?? {})
}

/**
 * What is wrong with the release files in `dir` for `version`, one line per problem; empty when
 * the release can go public.
 * @param {string} dir
 * @param {string} version
 * @returns {Promise<string[]>}
 */
export async function checkUpdateFiles(dir, version) {
  const problems = []
  for (const channel of CHANNELS) {
    for (const { suffix, ending } of PLATFORMS) {
      const yml = `${channel}${suffix}.yml`
      const name = `hml${channel === 'latest' ? '' : `-${channel}`}-${version}${ending}`
      for (const file of filesNamed(dir, yml, version, problems) ?? []) {
        const problem = await problemWith(dir, file, yml, name)
        if (problem) problems.push(problem)
      }
    }
  }
  problems.push(...(await macProblems(dir, version)))
  return problems
}

/** macOS has one update file, which names the zips it updates from and the dmgs. */
async function macProblems(dir, version) {
  const yml = 'latest-mac.yml'
  const problems = []
  const files = filesNamed(dir, yml, version, problems)
  if (!files) return problems
  const names = ['x64.zip', 'arm64.zip', 'x64.dmg', 'arm64.dmg'].map(
    (end) => `hml-${version}-mac-${end}`
  )
  for (const file of files) {
    const problem = names.includes(file.url)
      ? await problemWith(dir, file, yml, file.url)
      : `${yml} names ${JSON.stringify(file.url)}, which is no mac file of ${version}`
    if (problem) problems.push(problem)
  }
  for (const name of names) {
    if (!files.some((file) => file.url === name)) problems.push(`${yml} does not name ${name}`)
  }
  return problems
}

// `node scripts/checkUpdateFiles.mjs <folder with the release's files> <version>`
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [dir, version] = process.argv.slice(2)
  if (!dir || !version) {
    console.error('usage: checkUpdateFiles.mjs <folder> <version>')
    process.exit(2)
  }
  const problems = await checkUpdateFiles(dir, version)
  for (const problem of problems) console.error(problem)
  if (problems.length) process.exit(1)
  console.log('Every update file and every file they name is there.')
}
