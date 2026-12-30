import { readFileSync } from 'node:fs'
import path from 'node:path'
import { load } from 'js-yaml'
import { describe, expect, it } from 'vitest'
import { ensureDraft } from '../../scripts/draftRelease.mjs'

type Release = [tag: string, draft: boolean]

/** Runs ensureDraft against a repository with `releases`; `calls` gets what gh was asked. */
function run(releases: Release[], create = false): { calls: string[][] } {
  const calls: string[][] = []
  const gh = (...args: string[]): string => {
    calls.push(args)
    return args[0] === 'api' ? releases.map((r) => JSON.stringify(r) + '\n').join('') : ''
  }
  ensureDraft('v1.13.0', { create, repo: 'someone/hml', gh })
  return { calls }
}

const LIST = expect.arrayContaining([
  'api',
  '--paginate',
  'repos/someone/hml/releases?per_page=100'
])

describe('ensureDraft', () => {
  it('accepts a draft, and only reads', () => {
    for (const create of [true, false]) {
      expect(run([['v1.13.0', true]], create).calls).toEqual([LIST])
    }
  })

  it('refuses a release that is public, with a draft beside it or not', () => {
    for (const releases of [
      [['v1.13.0', false]],
      [
        ['v1.13.0', true],
        ['v1.13.0', false]
      ]
    ] as Release[][]) {
      for (const create of [true, false]) {
        expect(() => run(releases, create)).toThrow(/v1\.13\.0 is already public.*Bump the version/)
      }
    }
  })

  it('creates the draft when asked, and refuses otherwise', () => {
    const others: Release[] = [
      ['v1.12.3', false],
      ['v1.13.0-beta', true]
    ]
    expect(run(others, true).calls).toEqual([
      LIST,
      ['release', 'create', 'v1.13.0', '--draft', '--title', 'v1.13.0', '--notes', '']
    ])
    expect(() => run(others)).toThrow(/no draft release for v1\.13\.0/)
  })

  it('refuses two drafts: the builds could each use another one', () => {
    const two: Release[] = [
      ['v1.13.0', true],
      ['v1.13.0', true]
    ]
    expect(() => run(two, true)).toThrow(/2 draft releases for v1\.13\.0/)
  })

  it("creates nothing when GitHub can't be asked", () => {
    const calls: string[][] = []
    const gh = (...args: string[]): string => {
      calls.push(args)
      throw new Error('gh: HTTP 502')
    }
    expect(() => ensureDraft('v1.13.0', { create: true, repo: 'someone/hml', gh })).toThrow('502')
    expect(calls).toHaveLength(1)
  })
})

describe('release.yml', () => {
  interface Workflow {
    concurrency: Record<string, unknown>
    jobs: Record<string, { steps: { run?: string }[] }>
  }
  const file = path.join(__dirname, '../../.github/workflows/release.yml')
  const workflow = load(readFileSync(file, 'utf8')) as Workflow

  it('checks for a draft in every job that changes the release with gh, before it does', () => {
    const jobs = Object.entries(workflow.jobs).flatMap(([name, { steps }]) => {
      const text = steps.map(({ run }) => run ?? '').join('\n')
      const change = text.search(/gh release (create|edit|upload|delete)/)
      return change < 0 ? [] : [[name, text.slice(0, change).includes('draftRelease.mjs')]]
    })
    expect(jobs).toEqual([
      ['build', true],
      ['check', true],
      ['publish', true]
    ])
  })

  it('runs once at a time per tag, and never stops a run halfway', () => {
    expect(workflow.concurrency).toEqual({
      group: 'release-${{ github.ref }}',
      'cancel-in-progress': false
    })
  })
})
