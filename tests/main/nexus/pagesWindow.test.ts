import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nexusPagesFor } from '../../../src/main/nexus/pagesWindow'
import { createServices, type ServiceDeps } from '../../../src/main/services'
import { makePaths } from '../../../src/main/store/paths'

const electron = vi.hoisted(() => ({ windows: 0, loaded: [] as string[] }))
vi.mock('electron', () => ({
  app: { getPath: () => '/nowhere' },
  session: {
    fromPartition: () => ({
      setPermissionRequestHandler: () => undefined,
      setPermissionCheckHandler: () => undefined,
      on: () => undefined
    })
  },
  BrowserWindow: class {
    webContents = { on: () => undefined, setWindowOpenHandler: () => undefined }
    constructor() {
      electron.windows++
    }
    on = (): void => undefined
    async loadURL(url: string): Promise<void> {
      electron.loaded.push(url)
    }
    isDestroyed = (): boolean => false
    isMinimized = (): boolean => false
    setTitle = (): void => undefined
    show = (): void => undefined
    focus = (): void => undefined
  }
}))

const PAGE = 'https://www.nexusmods.com/valheim/mods/1?tab=files&file_id=2'

/** HML's services on an engine with these versions; `browser` collects what the browser opens. */
function start(karui?: string): { api: ReturnType<typeof createServices>; browser: string[] } {
  const browser: string[] = []
  const api = createServices({
    paths: makePaths(join(tmpdir(), 'hml-pages-window-unused')),
    shell: { openPath: async () => '', openExternal: async (url) => void browser.push(url) },
    nexusPages: nexusPagesFor(
      { ...process.versions, electron: '44.8.0', ...(karui ? { karui } : {}) },
      { parent: () => null, onLink: () => undefined, onFile: () => undefined }
    )
  } as Partial<ServiceDeps> as ServiceDeps)
  return { api, browser }
}

beforeEach(() => {
  electron.windows = 0
  electron.loaded = []
})

describe('nexusPagesFor', () => {
  it('opens Nexus pages in the browser on KarUI', async () => {
    const { api, browser } = start('0.4.0')
    // The renderer asks for HML's window first and opens the browser when there is none
    // (openNexusPages in store.ts), a few tabs at a time.
    await expect(api.nxOpenPages([PAGE])).rejects.toThrow(/can't open Nexus Mods pages/)
    await api.openExternal(PAGE)
    expect(browser).toEqual([PAGE])
    expect(electron.windows).toBe(0)
  })

  it('keeps the Nexus window on Electron', async () => {
    const { api, browser } = start()
    await api.nxOpenPages([PAGE])
    expect(electron.windows).toBe(1)
    expect(electron.loaded).toEqual([`${PAGE}&nxm=1`])
    expect(browser).toEqual([])
  })
})
