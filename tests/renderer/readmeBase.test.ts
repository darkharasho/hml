import { describe, expect, it } from 'vitest'
import {
  githubReadmeBase,
  resolveAgainst,
  resolveNode,
  type AttrNode
} from '../../src/renderer/src/readmeBase'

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

describe('fragment-only targets', () => {
  it('stay as they are: they mean the rendered page, not the base', () => {
    const raw = 'https://raw.githubusercontent.com/o/r/main/docs/'
    expect(resolveAgainst(raw, '#x')).toBe('#x')
    expect(resolveAgainst('https://github.com/o/r/blob/main/docs/', '#install')).toBe('#install')
  })
})

describe('resolveNode', () => {
  const node = (tagName: string, attrs: Record<string, string>): AttrNode => ({
    tagName,
    getAttribute: (n) => attrs[n] ?? null,
    setAttribute: (n, v) => void (attrs[n] = v)
  })
  const base = {
    base: 'https://raw.githubusercontent.com/o/r/main/',
    linkBase: 'https://github.com/o/r/blob/main/'
  }
  it('rewrites img src and a href, but not a fragment link', () => {
    const img = { src: 'a.png' }
    const a = { href: 'b.md' }
    const top = { href: '#x' }
    resolveNode(node('IMG', img), base)
    resolveNode(node('A', a), base)
    resolveNode(node('A', top), base)
    expect(img.src).toBe('https://raw.githubusercontent.com/o/r/main/a.png')
    expect(a.href).toBe('https://github.com/o/r/blob/main/b.md')
    expect(top.href).toBe('#x')
  })
  it('does nothing without a base', () => {
    const img = { src: 'a.png' }
    resolveNode(node('IMG', img), null)
    expect(img.src).toBe('a.png')
  })
})
