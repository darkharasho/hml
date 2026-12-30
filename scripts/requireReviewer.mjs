import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

// The release waits for the owner in the job that names a protected environment. A job that names a
// missing one makes GitHub create it with no reviewer and run at once, so the workflow asks first.

// GitHub's answer names the reviewers, so it is read here and never printed.
const runGh = (...args) =>
  execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })

/** Throws unless `environment` can be read and has a required reviewer. */
export function requireReviewer(environment, { repo, gh = runGh }) {
  let rules
  try {
    rules = JSON.parse(gh('api', `repos/${repo}/environments/${environment}`)).protection_rules
  } catch {
    throw new Error(
      `Can't read the environment ${environment}. It has to exist, with a required reviewer (docs/RELEASING.md).`
    )
  }
  if (!rules?.some((r) => r.type === 'required_reviewers' && r.reviewers?.length > 0)) {
    throw new Error(
      `The environment ${environment} has no required reviewer, so nothing would wait before publishing (docs/RELEASING.md).`
    )
  }
}

// `node scripts/requireReviewer.mjs <environment>`, with GH_TOKEN and GH_REPO (owner/repo) set
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [environment] = process.argv.slice(2)
  const repo = process.env.GH_REPO
  if (!environment || !repo) {
    console.error('usage: GH_REPO=<owner/repo> requireReviewer.mjs <environment>')
    process.exit(2)
  }
  try {
    requireReviewer(environment, { repo })
  } catch (e) {
    console.error(`::error::${e.message}`)
    process.exit(1)
  }
}
