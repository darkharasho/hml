import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

// The release workflow may only change a release nobody can see yet. Any of its jobs can be run
// again after the release is public, and uploading then deletes files that installed apps and
// KarUI's rescue program download.

const runGh = (...args) =>
  execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })

/** Throws unless `tag` has one release and it is a draft. With `create`, makes one if there is none. */
export function ensureDraft(tag, { create = false, repo, gh = runGh }) {
  // The whole list, as asking for one tag can't tell a public release with a draft beside it.
  const list = gh(
    'api',
    '--paginate',
    `repos/${repo}/releases?per_page=100`,
    '--jq',
    '.[] | [.tag_name, .draft] | @json'
  )
  const releases = list
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line))
    .filter(([name]) => name === tag)
  if (releases.some(([, draft]) => !draft)) {
    throw new Error(`${tag} is already public, so its files stay as they are. Bump the version.`)
  }
  if (releases.length > 1) {
    throw new Error(`There are ${releases.length} draft releases for ${tag}. Delete all but one.`)
  }
  if (releases.length === 1) return
  if (!create) throw new Error(`There is no draft release for ${tag}.`)
  gh('release', 'create', tag, '--draft', '--title', tag, '--notes', '')
}

// `node scripts/draftRelease.mjs <tag> [--create]`, with GH_TOKEN and GH_REPO (owner/repo) set
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [tag, option] = process.argv.slice(2)
  const repo = process.env.GH_REPO
  if (!tag || !repo || (option && option !== '--create')) {
    console.error('usage: GH_REPO=<owner/repo> draftRelease.mjs <tag> [--create]')
    process.exit(2)
  }
  try {
    ensureDraft(tag, { create: option === '--create', repo })
  } catch (e) {
    console.error(`::error::${e.message}`)
    process.exit(1)
  }
}
