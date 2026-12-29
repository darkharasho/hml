import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

// The name on the Windows certificate is a person's. The updater needs it in electron-builder.yml,
// and it may be nowhere in a workflow's log, summary or artifacts. This runs before `npm ci`, so it
// has no packages. Nothing here says the name, except to GitHub in the command that hides it.

/** `publisherName` in the text of electron-builder.yml. */
export function publisherName(yml) {
  const found = [...yml.matchAll(/^[ \t]+publisherName:(.*)$/gm)]
  const name = found[0]?.[1].trim().replace(/^(['"])(.*)\1$/, '$2')
  if (found.length !== 1 || !name || /^[[{|>&*'"]|\s#/.test(name)) {
    throw new Error("electron-builder.yml doesn't have one publisherName that is plain text.")
  }
  return name
}

/** The workflow command that has GitHub show *** for `name` in the rest of the job. */
export function maskCommand(name) {
  return `::add-mask::${name.replaceAll('%', '%25')}`
}

/** How far from each other the parts of a name still are the name: "Last, First", or with initials. */
const NEAR = 40

/**
 * Whether `name` is in `bytes`, in any case, as UTF-8 or in Windows' UTF-16: as it is, over several
 * lines, or with its parts near each other in another order.
 */
export function hasName(bytes, name) {
  const plain = (text) => text.toLowerCase().replace(/\s+/g, ' ')
  const wanted = plain(name).trim()
  const [first, ...others] = wanted.split(' ').map((part) => {
    const escaped = part.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&')
    return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'gu')
  })
  // UTF-16 can start at an odd byte, as when a program appends it to a log.
  const texts = [
    bytes.toString('utf8'),
    bytes.toString('utf16le'),
    bytes.subarray(1).toString('utf16le')
  ].map(plain)
  return texts.some(
    (text) =>
      text.includes(wanted) ||
      [...text.matchAll(first)].some(({ 0: { length }, index }) => {
        const around = text.slice(Math.max(0, index - NEAR), index + length + NEAR)
        return others.every((part) => around.search(part) !== -1)
      })
  )
}

/** `bytes` as text, less the lines that have `name` or a certificate's in them, and how many those are. */
function withoutNames(bytes, name) {
  const lines = bytes.toString('utf8').trimEnd().split(/\r?\n/)
  const kept = lines.filter(
    (line) => !/Developer ID [A-Z][a-z]+:/.test(line) && !hasName(Buffer.from(line), name)
  )
  return { text: kept.join('\n'), left: lines.length - kept.length }
}

// `node scripts/publisherName.mjs mask`: hides the name in the rest of a workflow job.
// `node scripts/publisherName.mjs show <file>...`: prints files that have no name in them, and
// fails for those that do, with only their names.
// `node scripts/publisherName.mjs rest <file>...`: prints files less the lines with a name in them,
// for a program that can't do its work without saying it.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [command, ...files] = process.argv.slice(2)
    const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
    const name = publisherName(readFileSync(path.join(root, 'electron-builder.yml'), 'utf8'))
    if (command === 'mask' && !files.length) {
      // Anywhere else this would print it.
      if (process.env.GITHUB_ACTIONS !== 'true') throw new Error('mask is for GitHub Actions.')
      console.log(maskCommand(name))
    } else if (command === 'show' && files.length) {
      for (const file of files) {
        const bytes = readFileSync(file)
        if (hasName(bytes, name)) {
          console.error(`::error::${path.basename(file)} has the publisher's name in it.`)
          process.exitCode = 1
        } else {
          console.log(`--- ${path.basename(file)}\n${bytes.toString('utf8')}`)
        }
      }
    } else if (command === 'rest' && files.length) {
      for (const file of files) {
        const { text, left } = withoutNames(readFileSync(file), name)
        if (hasName(Buffer.from(text), name)) {
          console.log(`::warning::${path.basename(file)} has the publisher's name in it.`)
        } else {
          console.log(
            `--- ${path.basename(file)}, without ${left} lines that name a person\n${text}`
          )
        }
      }
    } else {
      throw new Error('usage: publisherName.mjs mask | show <file>... | rest <file>...')
    }
  } catch (e) {
    console.error(`::error::${e.message}`)
    process.exitCode = 1
  }
}
