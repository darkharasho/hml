import type { UpdateApi, UpdateCheckResult, UpdateState } from '../shared/ipc'

// HML's own auto-update (electron-updater), the same behavior as AxiRoster's: download in the
// background, install on quit or on "Restart to update", check on launch and every 6 hours.
// electron-builder publishes to the GitHub release, which is where electron-updater looks.
// Nothing here imports Electron, so tests drive it with a fake updater.

export const UPDATE_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000

export const DEV_UPDATE_MESSAGE = 'Updates only run in the installed app.'

export const UNSIGNED_UPDATE_MESSAGE =
  "The update isn't signed by HML's publisher, so it wasn't installed."

/** What electron-updater logs with. */
export type UpdateLogger = Record<'info' | 'warn' | 'error', (message?: unknown) => void>

/** The subset of electron-updater's autoUpdater HML uses. */
export interface AutoUpdaterLike {
  logger: UpdateLogger | null
  autoDownload: boolean
  autoInstallOnAppQuit: boolean
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  on(event: string, listener: (...args: any[]) => void): unknown
  /**
   * Resolves null when the updater isn't active (e.g. Linux outside an AppImage); otherwise the
   * result may carry the downloadPromise of an update it started downloading.
   */
  checkForUpdates(): Promise<unknown>
  quitAndInstall(): void
}

export interface UpdaterDeps {
  isPackaged: boolean
  version: string
  /**
   * Loads electron-updater's autoUpdater. Called lazily, and only in a packaged build: the module
   * touches Electron internals when it loads.
   */
  load(): Promise<AutoUpdaterLike>
  /** Gets every new state (main forwards it to the renderer). */
  onState(state: UpdateState): void
  /** Why the downloaded update `file` can't be installed now, or null. Must be synchronous. */
  installProblem(file: string): string | null
  /**
   * An update gave the AppImage a new name and it is at this path now. HML quits right after, or is
   * quitting, so the work must be synchronous.
   */
  onMoved(appImage: string): void
  setInterval?: (fn: () => void, ms: number) => unknown
  warn?: (message: string) => void
  /** Where electron-updater's own log goes. */
  logger?: UpdateLogger
}

export interface Updater extends UpdateApi {
  /** The launch check plus the 6-hourly one; does nothing in a dev build or when called again. */
  start(): Promise<void>
  /** To be called when HML is about to quit, before electron-updater installs what it has. */
  beforeQuit(): void
}

/**
 * `text` without the name on HML's certificate, a person's. electron-updater puts it in what it says
 * about a signature, and people paste errors and logs in public.
 */
function withoutPublisher(text: string): string {
  if (/not signed by the application owner|Sign verification failed/.test(text)) {
    return UNSIGNED_UPDATE_MESSAGE
  }
  return /publisherNames|SignerCertificate|Signature validated using/.test(text)
    ? "Checked the update's signature."
    : text
}

/** `logger` without the publisher's name. */
function namelessLogger(logger: UpdateLogger): UpdateLogger {
  const nameless =
    (level: keyof UpdateLogger) =>
    (message?: unknown): void => {
      const text = message instanceof Error ? (message.stack ?? message.message) : String(message)
      logger[level](withoutPublisher(text))
    }
  return { info: nameless('info'), warn: nameless('warn'), error: nameless('error') }
}

/** electron-updater errors can carry response headers on later lines; the first says what failed. */
function firstLine(e: unknown): string {
  const msg = withoutPublisher(e instanceof Error ? e.message : String(e))
  return msg.split('\n')[0].trim() || 'Update check failed.'
}

export function createUpdater(deps: UpdaterDeps): Updater {
  const every = deps.setInterval ?? ((fn, ms) => setInterval(fn, ms))
  const warn = deps.warn ?? ((m) => console.warn(m))
  let state: UpdateState = { status: 'idle' }
  let loading: Promise<AutoUpdaterLike> | null = null
  let started = false
  /** Set once electron-updater is loaded. */
  let updater: AutoUpdaterLike | null = null
  let downloadedFile: string | null = null
  /** The state after a downloaded update was not installed. It stays until there is a better one. */
  let refused: Extract<UpdateState, { status: 'error' }> | null = null

  const set = (next: UpdateState): void => {
    refused = null
    state = next
    deps.onState(next)
  }
  const busy = (): boolean => state.status === 'downloading' || state.status === 'downloaded'

  /** A failed check changes nothing for an update that only waits for room. */
  const failed = (e: unknown): void => {
    if (!refused) set({ status: 'error', message: firstLine(e) })
  }

  function ensure(): Promise<AutoUpdaterLike> {
    loading ??= deps.load().then((u) => {
      u.logger = namelessLogger(deps.logger ?? console)
      u.autoDownload = true
      u.autoInstallOnAppQuit = true
      u.on('checking-for-update', () => {
        if (!busy() && !refused) set({ status: 'checking' })
      })
      u.on('update-available', (info: { version: string }) =>
        set({ status: 'downloading', version: info.version, percent: null })
      )
      u.on('update-not-available', () => set({ status: 'none' }))
      u.on('download-progress', (p: { percent: number }) =>
        set({
          status: 'downloading',
          version: state.status === 'downloading' ? state.version : '',
          percent: p.percent
        })
      )
      u.on('update-downloaded', (info: { version: string; downloadedFile?: string }) => {
        downloadedFile = info.downloadedFile ?? null
        set({ status: 'downloaded', version: info.version })
      })
      u.on('error', failed)
      u.on('appimage-filename-updated', deps.onMoved)
      updater = u
      return u
    })
    // A failed load can be retried by the next check.
    loading.catch(() => (loading = null))
    return loading
  }

  async function check(): Promise<UpdateCheckResult> {
    if (!deps.isPackaged) return { ok: false, error: DEV_UPDATE_MESSAGE }
    if (busy()) return { ok: true }
    try {
      const u = await ensure()
      const result = await u.checkForUpdates()
      if (result === null) return { ok: false, error: DEV_UPDATE_MESSAGE }
      // A failed download rejects this as well as emitting 'error' (which sets the state);
      // unhandled, it would be an unhandled rejection in main.
      const download = (result as { downloadPromise?: Promise<unknown> | null } | undefined)
        ?.downloadPromise
      download?.catch(() => undefined)
      return { ok: true }
    } catch (e) {
      failed(e)
      return { ok: false, error: firstLine(e) }
    }
  }

  const problem = (): string | null => downloadedFile && deps.installProblem(downloadedFile)

  function background(): void {
    if (busy()) return
    void check().then((r) => {
      if (!r.ok) warn(`HML update check failed: ${r.error}`)
    })
  }

  return {
    async start() {
      // Once only, so a second call can't stack another interval.
      if (!deps.isPackaged || started) return
      started = true
      background()
      every(background, UPDATE_CHECK_INTERVAL_MS)
    },
    check,
    async restart() {
      const ready = state.status === 'downloaded' ? state.version : refused?.ready
      if (ready === undefined) return
      const u = await ensure()
      const message = problem()
      if (message) {
        const next = { status: 'error', message, ready } as const
        set(next)
        refused = next
        return
      }
      refused = null
      u.quitAndInstall()
    },
    beforeQuit() {
      if (!updater) return
      const message = problem()
      // electron-updater looks at this once more when the app quits. It must be on until then: it
      // prepares for the install when the download ends.
      updater.autoInstallOnAppQuit = message === null
      if (message) warn(`HML update not installed: ${message}`)
    },
    async getState() {
      return state
    },
    async getVersion() {
      return deps.version
    }
  }
}
