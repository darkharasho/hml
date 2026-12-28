import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

// The KarUI CI run that the test build (karui-test-build.yml) takes its KarUI from: `ciRun` in
// karui.json, with the archive's sha256 in `sha256.win`.

const REPO = 'darkharasho/karui'
export const ARTIFACT = 'karui-archive-win'

const runGh = (...args) =>
  execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })

/**
 * The pinned run's `id` and the `commit` it built, or null if `config` (karui.json's contents) pins
 * none. Throws if the pin is incomplete, or the run can't give its archive.
 */
export function pinnedRun({ ciRun, sha256 }, { gh = runGh } = {}) {
  const hasArchive = !/^0*$/.test(sha256?.win ?? '')
  if (!ciRun && !hasArchive) return null
  if (!ciRun || !hasArchive) {
    throw new Error("karui.json must have both ciRun and that run's sha256.win, or neither.")
  }
  if (!Number.isSafeInteger(ciRun) || ciRun < 0) {
    throw new Error("karui.json's ciRun is not the number of a run.")
  }
  const api = (path, jq) =>
    gh('api', `repos/${REPO}/actions/runs/${ciRun}${path}`, '--jq', jq).trim()
  let commit
  let expired
  try {
    commit = api('', '.head_sha')
    expired = api(`/artifacts?name=${ARTIFACT}`, '.artifacts[].expired')
  } catch (e) {
    throw new Error(`KarUI's CI run ${ciRun} can't be read.`, { cause: e })
  }
  if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error(`KarUI's CI run ${ciRun} names no commit.`)
  if (!expired.split('\n').includes('false')) {
    const why = expired ? 'has expired' : 'does not exist'
    throw new Error(
      `${ARTIFACT} of KarUI's CI run ${ciRun} ${why}. Pin a run that has it: ciRun and sha256.win.`
    )
  }
  return { id: ciRun, commit }
}

// `node scripts/karuiRun.mjs >> "$GITHUB_OUTPUT"`, with GH_TOKEN set
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const config = JSON.parse(readFileSync(new URL('../karui.json', import.meta.url), 'utf8'))
    const run = pinnedRun(config)
    if (run) {
      console.log(`run=${run.id}\ncommit=${run.commit}`)
      console.error(`KarUI's CI run ${run.id}, of commit ${run.commit}`)
    } else {
      console.error(
        '::notice::karui.json pins no KarUI CI run yet (ciRun and sha256.win), so nothing is built.'
      )
    }
  } catch (e) {
    console.error(`::error::${e.message}`)
    process.exitCode = 1
  }
}
