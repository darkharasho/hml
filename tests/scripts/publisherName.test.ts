import { spawnSync, type SpawnSyncReturns } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { load } from 'js-yaml'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { hasName, maskCommand, publisherName } from '../../scripts/publisherName.mjs'

const NAME = 'Søme Pérson'
const yml = (value: string): string => `win:\n  azureSignOptions:\n    publisherName: ${value}\n`

describe('publisherName', () => {
  it('reads the name as YAML does', () => {
    for (const value of [NAME, `'${NAME}'`, `"${NAME}"`, `${NAME}  \r`]) {
      expect(publisherName(yml(value))).toBe(NAME)
    }
  })

  it('refuses what it would read wrongly, without saying it', () => {
    const wrong = [
      '',
      "''",
      `[${NAME}]`,
      `${NAME} # comment`,
      `\n      - ${NAME}`,
      `|\n      ${NAME}`
    ]
    for (const text of ['win: {}', yml(NAME) + yml(NAME), ...wrong.map(yml)]) {
      let message = ''
      try {
        publisherName(text)
      } catch (e) {
        message = (e as Error).message
      }
      expect(message).toMatch(/doesn't have one publisherName/)
      expect(message).not.toContain(NAME)
    }
  })

  it('escapes the name for GitHub', () => {
    expect(maskCommand('100% Someone')).toBe('::add-mask::100%25 Someone')
  })

  it('finds the name in any case and encoding', () => {
    const text = `CN=${NAME.toUpperCase()}, C=XX`
    for (const encoding of ['utf8', 'utf16le'] as const) {
      expect(hasName(Buffer.from(text, encoding), NAME)).toBe(true)
      expect(hasName(Buffer.from('CN=Somebody', encoding), NAME)).toBe(false)
    }
    expect(hasName(Buffer.concat([Buffer.from('a'), Buffer.from(text, 'utf16le')]), NAME)).toBe(
      true
    )
  })
})

describe('hasName', () => {
  const has = (text: string): boolean => hasName(Buffer.from(text), NAME)

  it('finds a name over several lines', () => {
    for (const text of ['O=Søme\r\n    Pérson, C=XX', 'Søme\tPérson', 'søme  \n\n PÉRSON']) {
      expect(has(text), text).toBe(true)
    }
    expect(hasName(Buffer.from('Søme\r\nPérson', 'utf16le'), NAME)).toBe(true)
  })

  it('finds its parts in another order or with something between', () => {
    for (const text of [
      'Pérson, Søme',
      'SN=Pérson, G=Søme',
      'Søme Q. Pérson',
      'some søme.pérson@x'
    ]) {
      expect(has(text), text).toBe(true)
    }
  })

  it('leaves alone a part by itself, in another word or far from the others', () => {
    for (const text of [
      'Søme file',
      'Pérson',
      'Sømewhere a pérsonal file',
      `Søme${' x'.repeat(40)} Pérson`
    ]) {
      expect(has(text), text).toBe(false)
    }
  })
})

describe('release.yml', () => {
  interface Step {
    if?: string
    uses?: string
    run?: string
  }
  const text = readFileSync('.github/workflows/release.yml', 'utf8')
  const { jobs } = load(text) as { jobs: Record<string, { steps: Step[] }> }

  // What electron-builder.yml and the certificates say reaches these jobs' logs.
  it.each([
    ['build', /release-cli\.mjs/, 'show'],
    ['build', /verifySignatures\.mjs/, 'show'],
    ['build-mac', /electron-builder --mac/, 'rest']
  ])('%s hides the name first, and what %s says goes to a file', (job, command, how) => {
    const { steps } = jobs[job]
    expect(steps[0].uses).toMatch(/^actions\/checkout@/)
    expect(steps[1].run).toBe('node scripts/publisherName.mjs mask')
    const at = steps.findIndex(({ run }) => command.test(run ?? ''))
    const file = /> ("\$RUNNER_TEMP\/[a-z]+\.txt") 2>&1$/.exec(steps[at].run!.trim())![1]
    expect(steps[at + 1].if).toMatch(/^always\(\)/)
    expect(steps[at + 1].run).toContain(`[ -f ${file} ]`)
    expect(steps[at + 1].run).toContain(`node scripts/publisherName.mjs ${how} ${file}`)
  })

  it('packages in no other job, and never lists the identities', () => {
    for (const [name, { steps }] of Object.entries(jobs)) {
      const runs = steps.map(({ run }) => run ?? '').join('\n')
      if (!name.startsWith('build'))
        expect(runs).not.toMatch(/electron-builder|release-cli|Signature/)
      expect(runs).not.toMatch(/^\s*security find-identity [^|]*$/m)
    }
  })
})

describe('the command', () => {
  let dir: string
  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'hml-publisher-'))
    mkdirSync(path.join(dir, 'scripts'))
    cpSync('scripts/publisherName.mjs', path.join(dir, 'scripts/publisherName.mjs'))
    writeFileSync(path.join(dir, 'electron-builder.yml'), yml(NAME))
    writeFileSync(path.join(dir, 'good.txt'), 'hml.exe: Valid\n')
    writeFileSync(path.join(dir, 'bad.txt'), `Signed by ${NAME}\nsecond line\n`)
  })
  afterEach(() => rmSync(dir, { recursive: true, force: true }))

  const run = (args: string[], env = {}): SpawnSyncReturns<string> =>
    spawnSync(process.execPath, ['scripts/publisherName.mjs', ...args], {
      cwd: dir,
      encoding: 'utf8',
      env: { ...process.env, GITHUB_ACTIONS: '', ...env }
    })

  it('hides the name on GitHub, and prints it nowhere else', () => {
    expect(run(['mask'], { GITHUB_ACTIONS: 'true' }).stdout).toBe(`::add-mask::${NAME}\n`)
    const local = run(['mask'])
    expect(local.status).toBe(1)
    expect(local.stdout + local.stderr).not.toContain(NAME)
  })

  it('prints a file without the name, and only what a file with it is called', () => {
    expect(run(['show', 'good.txt'])).toMatchObject({
      status: 0,
      stdout: '--- good.txt\nhml.exe: Valid\n\n'
    })
    const both = run(['show', 'bad.txt', 'good.txt'])
    expect(both.status).toBe(1)
    expect(both.stderr).toBe("::error::bad.txt has the publisher's name in it.\n")
    expect(both.stdout).toBe('--- good.txt\nhml.exe: Valid\n\n')
  })

  // The Mac's log always names the certificate, so refusing the whole file would show nothing.
  it('prints the lines without the name, and how many it left out', () => {
    const text = [
      'packaging arch=arm64',
      `signing identityName=Developer ID Application: ${NAME} (ABC)`,
      'signing identityName=Developer ID Application: Somebody Else (ABC)',
      'notarization successful'
    ].join('\r\n')
    writeFileSync(path.join(dir, 'mac.txt'), text)
    expect(run(['rest', 'mac.txt'])).toMatchObject({
      status: 0,
      stdout:
        '--- mac.txt, without 2 lines that name a person\npackaging arch=arm64\nnotarization successful\n'
    })
  })

  it('prints nothing of a file with the name over two lines', () => {
    writeFileSync(path.join(dir, 'split.txt'), NAME.replace(' ', '\n'))
    const { status, stdout, stderr } = run(['rest', 'split.txt'])
    expect(status).toBe(0)
    expect(stdout + stderr).toBe("::warning::split.txt has the publisher's name in it.\n")
  })

  it('fails for a file that is missing', () => {
    expect(run(['show', 'none.txt']).status).toBe(1)
  })
})
