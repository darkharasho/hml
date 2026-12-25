import { describe, expect, test } from 'vitest'
import { searchBoxes } from '../../src/renderer/src/searchBoxes'

/** A fake search box that records what was done to it. */
function box(): { focus(): void; select(): void; did: string[] } {
  const did: string[] = []
  return { did, focus: () => did.push('focus'), select: () => did.push('select') }
}

describe('searchBoxes', () => {
  test('focusActive focuses the visible search box', () => {
    // Hidden tabs stay mounted: the first box is registered but not showing.
    const hidden = box()
    const shown = box()
    const offHidden = searchBoxes.register({ current: hidden }, () => false)
    const offShown = searchBoxes.register({ current: shown }, () => true)
    expect(searchBoxes.focusActive()).toBe(true)
    expect(hidden.did).toEqual([])
    expect(shown.did).toEqual(['focus', 'select'])
    offShown()
    expect(searchBoxes.focusActive()).toBe(false)
    offHidden()
  })

  test('a box whose ref is empty is skipped', () => {
    const off = searchBoxes.register({ current: null }, () => true)
    expect(searchBoxes.focusActive()).toBe(false)
    off()
  })
})
