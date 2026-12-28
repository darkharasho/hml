import { readFileSync } from 'node:fs'
import path from 'node:path'
import { load } from 'js-yaml'
import { describe, expect, it } from 'vitest'
import { ARTIFACT, pinnedRun } from '../../scripts/karuiRun.mjs'

const COMMIT = 'a'.repeat(40)
const PIN = { ciRun: 123, sha256: { win: 'b'.repeat(64) } }
const NONE = '0'.repeat(64)

/** A `gh` for a run of COMMIT whose archives have these `expired` values. */
const gh =
  (expired: string, commit = COMMIT) =>
  (...args: string[]): string => {
    expect(args[1]).toMatch(/^repos\/darkharasho\/karui\/actions\/runs\/123(\/artifacts\?|$)/)
    return `${args[1].includes('/artifacts?') ? expired : commit}\n`
  }
const never = (): string => {
  throw new Error('asked GitHub')
}

describe('pinnedRun', () => {
  it("gives the run and the commit it's of", () => {
    expect(pinnedRun(PIN, { gh: gh('false') })).toEqual({ id: 123, commit: COMMIT })
    // Run again, it has the older attempt's too.
    expect(pinnedRun(PIN, { gh: gh('true\nfalse') })).toEqual({ id: 123, commit: COMMIT })
  })

  it('is null without a pin, and asks nobody', () => {
    expect(pinnedRun({ ciRun: 0, sha256: { win: NONE } }, { gh: never })).toBeNull()
    expect(pinnedRun({ sha256: { win: NONE } }, { gh: never })).toBeNull()
  })

  it('refuses half a pin and a run that is no number', () => {
    expect(() => pinnedRun({ ...PIN, ciRun: 0 }, { gh: never })).toThrow(/both ciRun and/)
    expect(() => pinnedRun({ ciRun: 123, sha256: { win: NONE } }, { gh: never })).toThrow(
      /both ciRun and/
    )
    for (const ciRun of ['123', 1.5, -1, '../../other']) {
      expect(() => pinnedRun({ ...PIN, ciRun }, { gh: never })).toThrow(/not the number/)
    }
  })

  it('says why a run is of no use', () => {
    expect(() => pinnedRun(PIN, { gh: gh('true') })).toThrow(/123 has expired/)
    expect(() => pinnedRun(PIN, { gh: gh('') })).toThrow(/123 does not exist/)
    expect(() => pinnedRun(PIN, { gh: gh('false', 'main\nx=1') })).toThrow(/names no commit/)
    expect(() => pinnedRun(PIN, { gh: never })).toThrow(/run 123 can't be read/)
  })
})

interface Step {
  name?: string
  uses?: string
  run?: string
  env?: Record<string, string>
  with?: Record<string, unknown>
}
interface Job {
  steps: Step[]
}

describe('karui-test-build.yml', () => {
  const text = readFileSync(
    path.join(__dirname, '../../.github/workflows/karui-test-build.yml'),
    'utf8'
  )
  const { on, permissions, jobs } = load(text) as {
    on: Record<string, { branches: string[] }>
    permissions: object
    jobs: Record<string, Job & { permissions?: object }>
  }
  const steps = Object.values(jobs).flatMap((job) => job.steps)

  it('runs on a push to karui alone, and may only read', () => {
    expect(Object.keys(on)).toEqual(['push'])
    expect(on.push.branches).toEqual(['karui'])
    expect(permissions).toEqual({ contents: 'read' })
    for (const job of Object.values(jobs)) expect(job.permissions).toBeUndefined()
  })

  it('gives the signing secrets to the step that signs and no other', () => {
    const signing = steps.filter((step) => JSON.stringify(step).includes('secrets.'))
    expect(signing.map(({ run }) => /release-cli\.mjs.* --sign/s.test(run ?? ''))).toEqual([true])
    expect(text.match(/secrets\.[A-Z]/g)).toHaveLength(3)
    expect(jobs.signed.steps).toContain(signing[0])
  })

  it('hides the name before anything else runs', () => {
    for (const { steps } of [jobs.signed, jobs.chain]) {
      expect(steps[0].uses).toMatch(/^actions\/checkout@/)
      expect(steps[1].run).toMatch(/scripts\/publisherName\.mjs mask$/)
    }
  })

  it('pins its actions, keeps no token, and puts no expression in a script', () => {
    for (const { uses, run, with: options } of steps) {
      if (uses) expect(uses).toMatch(/@[0-9a-f]{40}$/)
      if (uses?.startsWith('actions/checkout@')) {
        expect(options).toMatchObject({ 'persist-credentials': false })
      }
      expect(run ?? '').not.toContain('${{')
    }
  })

  it('uploads pictures and nothing else', () => {
    const uploads = steps.filter(({ uses }) => uses?.startsWith('actions/upload-artifact@'))
    expect(uploads.map((step) => step.with?.path)).toEqual([
      'karui/target/update-chain/pictures/*.png'
    ])
    expect(text).toContain(`-n ${ARTIFACT} `)
  })
})
