import { readFileSync } from 'node:fs'
import path from 'node:path'
import { load } from 'js-yaml'
import { describe, expect, it } from 'vitest'

type Step = { name?: string; uses?: string; run?: string; env?: Record<string, string> }
type Job = {
  needs?: string[]
  environment?: unknown
  permissions?: Record<string, string>
  uses?: string
  steps: Step[]
}
type Workflow = { permissions: Record<string, string>; jobs: Record<string, Job> }

const read = (name: string): Workflow =>
  load(
    readFileSync(path.join(import.meta.dirname, '../../.github/workflows', name), 'utf8')
  ) as Workflow

const release = read('release.yml')
const { jobs } = release

/** The steps of `job` whose script has `text` in it. */
const running = (job: string, text: string): Step[] =>
  jobs[job].steps.filter((s) => s.run?.includes(text))

// Both sign or publish.
describe.each(['release.yml', 'pages.yml'])('%s', (name) => {
  it('takes every action by commit', () => {
    const uses = Object.values(read(name).jobs)
      .flatMap((job) => [job.uses, ...(job.steps ?? []).map((s) => s.uses)])
      .filter((u) => u !== undefined)
    expect(uses.length).toBeGreaterThan(0)
    for (const u of uses) expect(u).toMatch(/@[0-9a-f]{40}$/)
  })
})

describe('release.yml', () => {
  it('waits for approval between checking the draft and publishing it', () => {
    expect(jobs.publish.needs).toEqual(['check'])
    expect(jobs.publish.environment).toBe('release')
    expect(jobs.check.needs).toEqual(['build', 'build-mac'])
    // Only publish waits.
    const waiting = Object.keys(jobs).filter((j) => jobs[j].environment !== undefined)
    expect(waiting).toEqual(['publish'])
  })

  it('publishes in one job only', () => {
    const publishing = Object.keys(jobs).filter((j) => running(j, '--draft=false').length > 0)
    expect(publishing).toEqual(['publish'])
  })

  it('checks the draft and the notes before the wait', () => {
    expect(running('check', 'scripts/draftRelease.mjs')).toHaveLength(1)
    expect(running('check', 'scripts/checkUpdateFiles.mjs')).toHaveLength(1)
    expect(running('check', 'scripts/releaseNotes.mjs')).toHaveLength(1)
    // After the wait they would replace what the owner tried and edited.
    expect(running('publish', '--notes')).toEqual([])
  })

  it('checks again that it is a draft before publishing', () => {
    const [checkout, first] = jobs.publish.steps
    expect(checkout.uses).toMatch(/^actions\/checkout@/)
    expect(first.run).toContain('scripts/draftRelease.mjs')
  })

  it.each([
    // Before the builds, before the owner is asked, and after the wait.
    ['draft', 'draftRelease.mjs "${GITHUB_REF#refs/tags/}" --create'],
    ['check', 'gh release edit'],
    ['publish', 'gh release edit']
  ])('refuses in %s to go on without a required reviewer', (job, change) => {
    const { steps } = jobs[job]
    const reviewer = steps.findIndex((s) => s.run?.includes('requireReviewer.mjs release'))
    expect(reviewer).toBeGreaterThan(0)
    expect(steps.findIndex((s) => s.run?.includes(change))).toBeGreaterThan(reviewer)
  })

  it('names the step after the wait by what it checks', () => {
    const [step] = running('publish', 'requireReviewer.mjs')
    expect(step.name).toBe('Check the environment still has a reviewer')
  })

  it('downloads the mac files for the draft check', () => {
    const [step] = running('check', 'gh release download')
    for (const pattern of ['*.yml', '*.dmg', '*.zip', '*.zip.blockmap']) {
      expect(step.run).toContain(`--pattern '${pattern}'`)
    }
  })

  it('lets a job write only if it changes the release', () => {
    expect(release.permissions).toEqual({ contents: 'read' })
    // Drafts are only listed to tokens that can write, so check needs it too.
    const writing = Object.keys(jobs).filter((j) => jobs[j].permissions !== undefined)
    expect(writing).toEqual(['draft', 'build', 'build-mac', 'check', 'publish'])
    for (const j of writing) expect(jobs[j].permissions).toEqual({ contents: 'write' })
  })
})
