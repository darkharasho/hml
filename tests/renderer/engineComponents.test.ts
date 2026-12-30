// What the components show on each engine, rendered to markup without a DOM.
import { createElement, type FunctionComponent, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Engine } from '../../src/shared/ipc'

const settings = { gamePathOverrides: {}, nexusPagesInBrowser: false }

vi.mock('../../src/renderer/src/store', () => {
  const state = { settingsOpen: true, settings, currentGame: null }
  return { useStore: (select: (s: unknown) => unknown) => select(state) }
})
// The real Modal is a portal into document.body.
vi.mock('../../src/renderer/src/components/ui', async (original) => ({
  ...(await original<object>()),
  Modal: ({ children }: { children: ReactNode }) => children
}))

/** A component's markup as `engine` draws it. Its path is a variable: tsc's node half has no JSX. */
async function markup(
  engine: Engine,
  file: string,
  name: string,
  props: object = {}
): Promise<string> {
  vi.stubGlobal('window', { hmlEngine: engine })
  const module: Record<string, FunctionComponent<object>> = await import(
    `../../src/renderer/src/components/${file}.tsx`
  )
  return renderToStaticMarkup(createElement(module[name]!, props))
}

afterEach(() => {
  vi.unstubAllGlobals()
  settings.nexusPagesInBrowser = false
})

describe('Settings', () => {
  const dialog = (engine: Engine): Promise<string> =>
    markup(engine, 'SettingsDialog', 'SettingsDialog')

  it('has no browser setting on KarUI', async () => {
    const html = await dialog('karui')
    expect(html).toContain('Use HML for Nexus downloads')
    expect(html).not.toContain('Download pages in my browser')
  })

  it('has it on Electron', async () => {
    expect(await dialog('electron')).toContain('Download pages in my browser')
  })
})

describe('a Nexus mod still to install', () => {
  const rows = (engine: Engine): Promise<string> =>
    markup(engine, 'PendingNexusList', 'PendingNexusRows', {
      rows: [{ key: 'k', name: 'Mod', version: '1.0.0', url: 'u', modId: 1 }],
      target: { game: 'repo', profileId: 'p' }
    })
  const inWindow = 'Nexus Mods window'
  const inBrowser = 'Opens its page in your browser.'

  it('opens in the browser on KarUI', async () => {
    const html = await rows('karui')
    expect(html).toContain(inBrowser)
    expect(html).not.toContain(inWindow)
  })

  it("opens in HML's window on Electron, or in the browser by the setting", async () => {
    expect(await rows('electron')).toContain(inWindow)
    settings.nexusPagesInBrowser = true
    expect(await rows('electron')).toContain(inBrowser)
  })
})
