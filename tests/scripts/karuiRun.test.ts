import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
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
  'timeout-minutes'?: number
}
interface Job {
  'timeout-minutes'?: number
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

  const at = (text: RegExp): number => {
    const found = jobs.windows.steps.flatMap((step, i) =>
      text.test(JSON.stringify(step)) ? [i] : []
    )
    expect(found).toHaveLength(1)
    return found[0]
  }

  it('gives the signing secrets to the step that signs and no other', () => {
    const signing = jobs.windows.steps[at(/release-cli\.mjs.* --sign /)]
    expect(steps.filter((step) => JSON.stringify(step).includes('secrets.'))).toEqual([signing])
    expect(text.match(/secrets\.[A-Z]/g)).toHaveLength(3)
  })

  it('hides the name first, and has nothing of the chain before the signatures are checked', () => {
    expect(jobs.windows.steps[0].uses).toMatch(/^actions\/checkout@/)
    expect(jobs.windows.steps[1].run).toBe('node scripts/publisherName.mjs mask')
    const order = [
      at(/release-cli\.mjs/),
      at(/verifySignatures\.mjs/),
      at(/\.IdentityService/),
      at(/"repository":"darkharasho\/karui"/),
      at(/"working-directory":"karui","run":"npm ci"/),
      at(/update-chain\/windows\.mjs/)
    ]
    expect(order).toEqual([...order].sort((a, b) => a - b))
    expect(at(/KARUI_DISPOSABLE_WINDOWS/)).toBe(order.at(-1))
  })

  it('runs every case of the chain, with the signed packages', () => {
    const { run } = jobs.windows.steps[at(/update-chain\/windows\.mjs/)]
    expect(run).toContain('--signed "$RUNNER_TEMP/signed/karui"')
    expect(run).not.toContain('--only')
    // Where karui-release puts both of the packages that it needs, a folder per channel.
    expect(jobs.windows.steps[at(/release-cli\.mjs/)].run).toContain('--out "$RUNNER_TEMP/signed"')
  })

  it('fails when the pinned KarUI has no case for the signed way back', () => {
    const step = jobs.windows.steps[at(/signed-back/)]
    expect(at(/signed-back/)).toBe(at(/update-chain\/windows\.mjs/) + 1)
    // Only after a chain that passed.
    expect(step).not.toHaveProperty('if')
    expect(step).not.toHaveProperty('continue-on-error')
    const dir = mkdtempSync(path.join(tmpdir(), 'hml-chain-'))
    try {
      const check = (chain: string): { status: number | null; stdout: string } => {
        writeFileSync(path.join(dir, 'chain.txt'), chain)
        const env = { ...process.env, RUNNER_TEMP: dir }
        return spawnSync('bash', ['-e', '-c', step.run!], { encoding: 'utf8', env })
      }
      expect(check('ok signed (52.4 s)\nok signed-back (60.1 s)\n').status).toBe(0)
      for (const chain of ['ok signed (52.4 s)\n', 'skipped signed-back (no --signed)\n', '']) {
        const { status, stdout } = check(chain)
        expect(status).toBe(1)
        expect(stdout).toBe(
          '::error::the pinned KarUI is older than the case signed-back: pin a newer run\n'
        )
      }
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('leaves time for the steps after the chain', () => {
    const limits = jobs.windows.steps.map((step) => step['timeout-minutes'] ?? 0)
    expect(limits.reduce((sum, minutes) => sum + minutes)).toBeLessThanOrEqual(160)
    expect(jobs.windows['timeout-minutes']).toBe(180)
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

  it('uploads pictures and nothing else, and leaves nothing in a cache', () => {
    const uploads = steps.filter(({ uses }) => uses?.startsWith('actions/upload-artifact@'))
    expect(uploads.map((step) => step.with?.path)).toEqual([
      'karui/target/update-chain/pictures/*.png'
    ])
    expect(steps.filter(({ uses }) => uses?.startsWith('actions/cache'))).toEqual([])
    expect(steps.filter((step) => step.with?.cache)).toEqual([])
    expect(text).toContain(`-n ${ARTIFACT} `)
  })
})
