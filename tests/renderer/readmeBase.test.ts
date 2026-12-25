import { describe, expect, it } from 'vitest'
import { githubReadmeBase, resolveAgainst } from '../../src/renderer/src/readmeBase'

describe('githubReadmeBase', () => {
  it('gives the raw directory for images and the blob directory for links', () => {
    expect(githubReadmeBase('https://raw.githubusercontent.com/o/r/main/mods/a/README.md')).toEqual(
      {
        base: 'https://raw.githubusercontent.com/o/r/main/mods/a/',
        linkBase: 'https://github.com/o/r/blob/main/mods/a/'
      }
    )
    expect(githubReadmeBase('https://raw.githubusercontent.com/o/r/HEAD/README.md')).toEqual({
      base: 'https://raw.githubusercontent.com/o/r/HEAD/',
      linkBase: 'https://github.com/o/r/blob/HEAD/'
    })
  })
  it('gives nothing for other hosts or no README', () => {
    expect(githubReadmeBase(undefined)).toBeNull()
    expect(githubReadmeBase('https://evil.test/o/r/main/README.md')).toBeNull()
    expect(githubReadmeBase('http://raw.githubusercontent.com/o/r/main/README.md')).toBeNull()
    expect(githubReadmeBase('https://raw.githubusercontent.com/o/r')).toBeNull()
  })
})

describe('resolveAgainst', () => {
  const raw = 'https://raw.githubusercontent.com/o/r/main/docs/'
  it('resolves relative references', () => {
    expect(resolveAgainst(raw, 'a.png')).toBe(`${raw}a.png`)
    expect(resolveAgainst(raw, '../a.png')).toBe('https://raw.githubusercontent.com/o/r/main/a.png')
    expect(resolveAgainst(raw, '/a.png')).toBe('https://raw.githubusercontent.com/a.png')
  })
  it('leaves absolute, protocol-relative and dangerous targets alone', () => {
    for (const t of [
      'https://x.test/a.png',
      'mailto:a@b.c',
      '//evil.test/a.png',
      '\\\\evil.test\\a',
      'javascript:alert(1)',
      'file:///etc/x',
      'java\tscript:x'
    ])
      expect(resolveAgainst(raw, t), t).toBe(t)
  })
  it('ignores a base that is not http(s) or missing', () => {
    for (const b of [undefined, '', 'file:///home/u/', 'app://x/', 'javascript:x'])
      expect(resolveAgainst(b, 'a.png')).toBe('a.png')
  })
})
