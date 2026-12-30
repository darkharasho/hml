/// <reference types="vite/client" />
import type { Engine, HmlApi, UpdateApi, UpdateState, WindowApi } from '../../shared/ipc'
import type { HmlEvent } from '../../shared/types'

declare global {
  interface Window {
    hml: HmlApi
    hmlEvents: { on(cb: (e: HmlEvent) => void): () => void }
    /** `process.platform` of the main process, from the preload. */
    hmlPlatform?: string
    /** What HML runs on, from the preload. */
    hmlEngine: Engine
    hmlFiles: { getPathForFile(file: File): string }
    hmlWindow: WindowApi & { onMaximizedChange(cb: (maximized: boolean) => void): () => void }
    hmlUpdate: UpdateApi & { onState(cb: (state: UpdateState) => void): () => void }
  }
}

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      /** KarUI only (Markdown.karui.tsx): Markdown drawn by the host; links come to onLinkClick. */
      'karui-markdown': {
        source: string
        base?: string
        linkBase?: string
        onLinkClick?: (e: { href: string }) => void
      }
    }
  }
}
