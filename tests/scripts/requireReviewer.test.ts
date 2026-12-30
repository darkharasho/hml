import { describe, expect, it } from 'vitest'
import { requireReviewer } from '../../scripts/requireReviewer.mjs'

/** Runs requireReviewer against GitHub's answer for the environment. */
function run(answer: object | Error): string[][] {
  const calls: string[][] = []
  const gh = (...args: string[]): string => {
    calls.push(args)
    if (answer instanceof Error) throw answer
    return JSON.stringify(answer)
  }
  requireReviewer('release', { repo: 'someone/hml', gh })
  return calls
}

const reviewers = (n: number): object => ({
  type: 'required_reviewers',
  reviewers: Array.from({ length: n }, () => ({ type: 'User' }))
})

describe('requireReviewer', () => {
  it('accepts an environment with a reviewer, and only reads', () => {
    expect(run({ protection_rules: [{ type: 'branch_policy' }, reviewers(1)] })).toEqual([
      ['api', 'repos/someone/hml/environments/release']
    ])
  })

  it('refuses an environment that waits for nobody', () => {
    // What GitHub makes when a job names one that is missing, and near misses.
    for (const protection_rules of [
      [],
      [{ type: 'branch_policy' }, { type: 'wait_timer' }],
      [reviewers(0)]
    ]) {
      expect(() => run({ protection_rules })).toThrow(/no required reviewer/)
    }
  })

  it('refuses when it cannot read the environment', () => {
    expect(() => run(new Error('HTTP 404'))).toThrow(/Can't read the environment release/)
  })
})
