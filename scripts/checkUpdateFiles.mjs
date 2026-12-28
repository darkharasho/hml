import { createHash } from 'node:crypto'
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { load } from 'js-yaml'

// The last check before a release goes public: the Linux and Windows update files of every channel
// are in the draft, and so is every file they name, whole. Installed apps update from these, and
// KarUI's rescue program installs from the electron ones, so a gap leaves people without an update
// or without a working app.

const CHANNELS = ['latest', 'karui', 'electron']
const PLATFORMS = [
  { suffix: '-linux', extension: '.AppImage' },
  { suffix: '', extension: '.exe' }
]

async function sha512Of(file) {
  const hash = createHash('sha512')
  for await (const chunk of createReadStream(file)) hash.update(chunk)
  return hash.digest('base64')
}

/** What is wrong with one file an update file names, or null. */
async function problemWith(dir, { url: name, size, sha512 }, yml) {
  if (typeof name !== 'string' || !/^[\w.-]+$/.test(name)) {
    return `${yml} names ${JSON.stringify(name)}, which is not a plain file name`
  }
  if (typeof size !== 'number') return `${yml} gives no size for ${name}`
  if (typeof sha512 !== 'string') return `${yml} gives no SHA-512 for ${name}`
  const file = path.join(dir, name)
  if (!existsSync(file)) return `${yml}: ${name} is missing`
  const actual = statSync(file).size
  if (actual !== size) return `${yml}: ${name} has ${actual} bytes, not ${size}`
  if ((await sha512Of(file)) !== sha512) return `${yml}: ${name} has another SHA-512`
  // Windows updates download only what changed with it.
  if (name.endsWith('.exe') && !existsSync(`${file}.blockmap`)) {
    return `${yml}: ${name}.blockmap is missing`
  }
  return null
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
  const namedBy = new Map()
  for (const channel of CHANNELS) {
    for (const { suffix, extension } of PLATFORMS) {
      const yml = `${channel}${suffix}.yml`
      if (!existsSync(path.join(dir, yml))) {
        problems.push(`${yml} is missing`)
        continue
      }
      let update
      try {
        update = load(readFileSync(path.join(dir, yml), 'utf8'))
      } catch (e) {
        problems.push(`${yml} can't be read: ${e.message}`)
        continue
      }
      if (update?.version !== version) {
        problems.push(`${yml} is for version ${update?.version}, not ${version}`)
      }
      const files = Array.isArray(update?.files) ? update.files : []
      if (!files.some((file) => String(file?.url).endsWith(extension))) {
        problems.push(`${yml} names no ${extension}`)
        continue
      }
      for (const file of files) {
        const other = namedBy.get(file.url)
        if (other) problems.push(`${other} and ${yml} both name ${file.url}`)
        namedBy.set(file.url, yml)
        const problem = await problemWith(dir, file, yml)
        if (problem) problems.push(problem)
      }
    }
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
