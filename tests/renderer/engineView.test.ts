import { describe, expect, it } from 'vitest'
import {
  installAllNexusTitle,
  installNexusTitle,
  pagesOpenInBrowser,
  showsBrowserSetting,
  versionLabel
} from '../../src/renderer/src/engineView'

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

describe('pagesOpenInBrowser', () => {
  it('is always so on KarUI, and on Electron when the setting says so', () => {
    expect(pagesOpenInBrowser('karui', false)).toBe(true)
    expect(pagesOpenInBrowser('karui', true)).toBe(true)
    expect(pagesOpenInBrowser('electron', true)).toBe(true)
    expect(pagesOpenInBrowser('electron', false)).toBe(false)
  })
})

describe('the Nexus install buttons', () => {
  it("name HML's window when the pages open there", () => {
    expect(installNexusTitle(false)).toBe(
      "Opens its page in HML's Nexus Mods window. The download installs here."
    )
    expect(installAllNexusTitle(false)).toBe(
      "Opens each page in HML's Nexus Mods window. The downloads install here."
    )
  })

  it('promise an install from the browser only if HML handles the links', () => {
    expect(installNexusTitle(true)).toBe(
      'Opens its page in your browser. If HML handles Nexus download links, "Mod Manager Download" there installs it into the profile you have open.'
    )
    expect(installAllNexusTitle(true)).toBe(
      'Opens the pages in your browser. If HML handles Nexus download links, "Mod Manager Download" there installs into the profile you have open.'
    )
  })
})
