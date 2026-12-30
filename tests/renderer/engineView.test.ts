import { describe, expect, it } from 'vitest'
import { showsBrowserSetting, versionLabel } from '../../src/renderer/src/engineView'

describe('versionLabel', () => {
  it('says when this is the KarUI beta', () => {
    expect(versionLabel('1.13.0', 'karui')).toBe('HML v1.13.0 KarUI beta')
  })

  it('says only the version on Electron', () => {
    expect(versionLabel('1.13.0', 'electron')).toBe('HML v1.13.0')
  })

  it('is just the name until the version is known', () => {
    expect(versionLabel(null, 'electron')).toBe('HML')
    expect(versionLabel(null, 'karui')).toBe('HML')
  })
})

describe('showsBrowserSetting', () => {
  it('is false only on KarUI, where download pages always open in the browser', () => {
    expect(showsBrowserSetting('karui')).toBe(false)
    expect(showsBrowserSetting('electron')).toBe(true)
  })
})
