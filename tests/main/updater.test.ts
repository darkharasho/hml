import { afterEach, beforeEach, describe, expect, test, vi, type Mock } from 'vitest'
import {
  DEV_UPDATE_MESSAGE,
  UNSIGNED_UPDATE_MESSAGE,
  UPDATE_CHECK_INTERVAL_MS,
  createUpdater,
  type AutoUpdaterLike,
  type Updater
} from '../../src/main/updater'
import type { UpdateState } from '../../src/shared/ipc'
import { UPDATE_METHODS, updateChannel } from '../../src/shared/ipc'

type Listener = (...args: unknown[]) => void

function fakeUpdater(): AutoUpdaterLike & {
  emit(event: string, ...args: unknown[]): void
  checks: number
  installs: number
  nextCheck: () => Promise<unknown>
} {
  const listeners = new Map<string, Listener[]>()
  const u = {
    logger: console as AutoUpdaterLike['logger'],
    autoDownload: false,
    autoInstallOnAppQuit: false,
    checks: 0,
    installs: 0,
    nextCheck: (): Promise<unknown> => Promise.resolve({}),
    on(event: string, l: Listener) {
      listeners.set(event, [...(listeners.get(event) ?? []), l])
      return u
    },
    emit(event: string, ...args: unknown[]) {
      for (const l of listeners.get(event) ?? []) l(...args)
    },
    checkForUpdates() {
      u.checks++
      return u.nextCheck()
    },
    quitAndInstall() {
      u.installs++
    }
  }
  return u
}

function setup(isPackaged = true): {
  u: ReturnType<typeof fakeUpdater>
  states: UpdateState[]
  load: Mock<() => Promise<AutoUpdaterLike>>
  warn: Mock<(m: string) => void>
  installProblem: Mock<(file: string) => string | null>
  onMoved: Mock<(appImage: string) => void>
  logger: Record<'info' | 'warn' | 'error', Mock<(message?: unknown) => void>>
  updater: Updater
} {
  const u = fakeUpdater()
  const states: UpdateState[] = []
  const load = vi.fn<() => Promise<AutoUpdaterLike>>(async () => u)
  const warn = vi.fn<(m: string) => void>()
  const installProblem = vi.fn<(file: string) => string | null>(() => null)
  const onMoved = vi.fn<(appImage: string) => void>()
  const write = (): Mock<(message?: unknown) => void> => vi.fn<(message?: unknown) => void>()
  const logger = { info: write(), warn: write(), error: write() }
  const updater = createUpdater({
    isPackaged,
    version: '1.0.0',
    load,
    onState: (s) => states.push(s),
    installProblem,
    onMoved,
    logger,
    warn
  })
  return { u, states, load, warn, installProblem, onMoved, logger, updater }
}

describe('dev build', () => {
  test('never loads electron-updater, and a manual check says why', async () => {
    const { updater, load } = setup(false)
    await updater.start()
    expect(await updater.check()).toEqual({ ok: false, error: DEV_UPDATE_MESSAGE })
    await updater.restart()
    expect(load).not.toHaveBeenCalled()
    expect(await updater.getState()).toEqual({ status: 'idle' })
  })

  test('reports the app version', async () => {
    expect(await setup(false).updater.getVersion()).toBe('1.0.0')
  })
})

describe('packaged build', () => {
  test('a check loads the updater once and turns on auto download and install on quit', async () => {
    const { updater, u, load } = setup()
    expect(await updater.check()).toEqual({ ok: true })
    expect(await updater.check()).toEqual({ ok: true })
    expect(load).toHaveBeenCalledTimes(1)
    expect(u.autoDownload).toBe(true)
    expect(u.autoInstallOnAppQuit).toBe(true)
    expect(u.checks).toBe(2)
  })

  test('forwards updater events as states', async () => {
    const { updater, u, states } = setup()
    await updater.check()
    u.emit('checking-for-update')
    u.emit('update-not-available', { version: '1.0.0' })
    u.emit('checking-for-update')
    u.emit('update-available', { version: '1.1.0' })
    u.emit('download-progress', { percent: 42.4 })
    u.emit('update-downloaded', { version: '1.1.0' })
    expect(states).toEqual([
      { status: 'checking' },
      { status: 'none' },
      { status: 'checking' },
      { status: 'downloading', version: '1.1.0', percent: null },
      { status: 'downloading', version: '1.1.0', percent: 42.4 },
      { status: 'downloaded', version: '1.1.0' }
    ])
    expect(await updater.getState()).toEqual({ status: 'downloaded', version: '1.1.0' })
  })

  test('an error event keeps only its first line', async () => {
    const { updater, u } = setup()
    await updater.check()
    u.emit('error', new Error('Cannot find latest.yml: HttpError: 404\nHeaders: {...}'))
    expect(await updater.getState()).toEqual({
      status: 'error',
      message: 'Cannot find latest.yml: HttpError: 404'
    })
  })

  test('a failed check returns the error and sets the error state', async () => {
    const { updater, u } = setup()
    u.nextCheck = () => Promise.reject(new Error('net::ERR_INTERNET_DISCONNECTED'))
    expect(await updater.check()).toEqual({ ok: false, error: 'net::ERR_INTERNET_DISCONNECTED' })
    expect(await updater.getState()).toEqual({
      status: 'error',
      message: 'net::ERR_INTERNET_DISCONNECTED'
    })
  })

  test('an inactive updater (Linux outside an AppImage) answers like a dev build', async () => {
    const { updater, u } = setup()
    u.nextCheck = () => Promise.resolve(null)
    expect(await updater.check()).toEqual({ ok: false, error: DEV_UPDATE_MESSAGE })
  })

  test('a failed load is retried by the next check', async () => {
    const { updater, load, u } = setup()
    load.mockRejectedValueOnce(new Error('boom'))
    expect(await updater.check()).toEqual({ ok: false, error: 'boom' })
    expect(await updater.check()).toEqual({ ok: true })
    expect(u.checks).toBe(1)
  })

  test('no new check while an update downloads or waits for a restart', async () => {
    const { updater, u } = setup()
    await updater.check()
    u.emit('update-available', { version: '1.1.0' })
    expect(await updater.check()).toEqual({ ok: true })
    u.emit('update-downloaded', { version: '1.1.0' })
    expect(await updater.check()).toEqual({ ok: true })
    u.emit('checking-for-update')
    expect(await updater.getState()).toEqual({ status: 'downloaded', version: '1.1.0' })
    expect(u.checks).toBe(1)
  })

  test('a failed download from a check is not an unhandled rejection', async () => {
    const { updater, u } = setup()
    const failed = Promise.reject(new Error('download failed'))
    const caught = vi.spyOn(failed, 'catch')
    u.nextCheck = () => Promise.resolve({ downloadPromise: failed })
    expect(await updater.check()).toEqual({ ok: true })
    expect(caught).toHaveBeenCalled()
    // An unhandled rejection would fail the run; give it a turn to surface.
    await new Promise((r) => setTimeout(r, 0))
  })

  test('passes on where the update put the AppImage, at once', async () => {
    const { updater, u, onMoved } = setup()
    await updater.check()
    u.emit('appimage-filename-updated', '/apps/hml-1.1.0.AppImage')
    expect(onMoved).toHaveBeenCalledWith('/apps/hml-1.1.0.AppImage')
  })

  test('restart installs only once an update is downloaded', async () => {
    const { updater, u } = setup()
    await updater.check()
    await updater.restart()
    expect(u.installs).toBe(0)
    u.emit('update-downloaded', { version: '1.1.0' })
    await updater.restart()
    expect(u.installs).toBe(1)
  })
})

// What electron-updater 6.8.9 says when a file isn't signed by one of its `publisherNames`.
describe("an update that isn't signed by the publisher", () => {
  const NAME = 'Søme Pérson'
  const details = `publisherNames: ${NAME}, raw info: {\n  "SignerCertificate": {\n    "Subject": "CN=${NAME}"\n  }\n}`
  const message = `New version 1.1.0 is not signed by the application owner: ${details}`
  const refusal = (): Error =>
    Object.assign(new Error(message), { code: 'ERR_UPDATER_INVALID_SIGNATURE' })

  test('is told without the name, by the event and by the check', async () => {
    const { updater, u, states } = setup()
    u.nextCheck = async () => {
      u.emit('error', refusal(), String(refusal().stack))
      throw refusal()
    }
    expect(await updater.check()).toEqual({ ok: false, error: UNSIGNED_UPDATE_MESSAGE })
    expect(states).toContainEqual({ status: 'error', message: UNSIGNED_UPDATE_MESSAGE })
    expect(JSON.stringify(states)).not.toContain(NAME)
    expect(UNSIGNED_UPDATE_MESSAGE).toMatch(/isn't signed by HML's publisher.*wasn't installed/)
  })

  test('is told without the name when the error lost its code', async () => {
    const { updater, u } = setup()
    await updater.check()
    u.emit('error', new Error(message))
    expect(await updater.getState()).toEqual({ status: 'error', message: UNSIGNED_UPDATE_MESSAGE })
  })

  test('is warned about without the name', async () => {
    const { updater, u, warn } = setup()
    u.nextCheck = () => Promise.reject(refusal())
    await updater.start()
    await vi.waitFor(() => expect(warn).toHaveBeenCalled())
    expect(warn).toHaveBeenCalledWith(`HML update check failed: ${UNSIGNED_UPDATE_MESSAGE}`)
  })

  test("keeps the name out of electron-updater's own log", async () => {
    const { updater, u, logger } = setup()
    await updater.check()
    const log = u.logger!
    log.warn(`Signature validated using only CN ${NAME}. Please add your full Distinguished Name`)
    log.warn(`Sign verification failed, installer signed with incorrect certificate: ${details}`)
    log.error(`Error: ${refusal().stack}`)
    log.error(refusal())
    log.info(`{"SignerCertificate":{"Subject":"CN=${NAME}"}}`)
    log.info('Checking for update')
    log.warn('Cannot parse blockmap')
    const lines = [logger.info, logger.warn, logger.error].flatMap((write) => write.mock.calls)
    expect(JSON.stringify(lines)).not.toContain('Pérson')
    expect(logger.info).toHaveBeenLastCalledWith('Checking for update')
    expect(logger.warn).toHaveBeenLastCalledWith('Cannot parse blockmap')
    expect(logger.error).toHaveBeenLastCalledWith(UNSIGNED_UPDATE_MESSAGE)
  })
})

describe('an update that would not fit', () => {
  const downloaded = { version: '1.1.0', downloadedFile: '/cache/hml-1.1.0.AppImage' }
  const problem = "There isn't enough space in /apps to install the update."

  test('a restart says so instead of quitting, and works once there is room', async () => {
    const { updater, u, installProblem } = setup()
    await updater.check()
    u.emit('update-downloaded', downloaded)
    installProblem.mockReturnValue(problem)
    await updater.restart()
    expect(installProblem).toHaveBeenCalledWith('/cache/hml-1.1.0.AppImage')
    expect(u.installs).toBe(0)
    const blocked = { status: 'error', message: problem, ready: '1.1.0' }
    expect(await updater.getState()).toEqual(blocked)
    await updater.restart()
    expect(await updater.getState()).toEqual(blocked)
    installProblem.mockReturnValue(null)
    await updater.restart()
    expect(u.installs).toBe(1)
    expect(u.checks).toBe(1)
  })

  test('a check that fails meanwhile keeps the update that is ready', async () => {
    const { updater, u, installProblem } = setup()
    await updater.check()
    u.emit('update-downloaded', downloaded)
    installProblem.mockReturnValue(problem)
    await updater.restart()
    const blocked = await updater.getState()
    u.nextCheck = async () => {
      u.emit('checking-for-update')
      expect(await updater.getState()).toEqual(blocked)
      u.emit('error', new Error('offline'))
      throw new Error('offline')
    }
    expect(await updater.check()).toEqual({ ok: false, error: 'offline' })
    expect(await updater.getState()).toEqual(blocked)
    installProblem.mockReturnValue(null)
    await updater.restart()
    expect(u.installs).toBe(1)
    // What goes wrong in the install itself is told.
    u.emit('error', new Error('mv failed'))
    expect(await updater.getState()).toEqual({ status: 'error', message: 'mv failed' })
  })

  test('a newer update can still be found meanwhile', async () => {
    const { updater, u, installProblem } = setup()
    await updater.check()
    u.emit('update-downloaded', downloaded)
    installProblem.mockReturnValue(problem)
    await updater.restart()
    expect(await updater.check()).toEqual({ ok: true })
    expect(u.checks).toBe(2)
  })

  test('quitting skips the install, as long as it would not fit', async () => {
    const { updater, u, installProblem, warn } = setup()
    await updater.check()
    u.emit('update-downloaded', downloaded)
    // electron-updater installs on quit only if this is on when the download ends.
    expect(u.autoInstallOnAppQuit).toBe(true)
    installProblem.mockReturnValue(problem)
    updater.beforeQuit()
    expect(u.autoInstallOnAppQuit).toBe(false)
    expect(warn).toHaveBeenCalledWith(`HML update not installed: ${problem}`)
    // The quit may have been cancelled.
    installProblem.mockReturnValue(null)
    updater.beforeQuit()
    expect(u.autoInstallOnAppQuit).toBe(true)
  })

  test('quitting without a downloaded update looks at nothing', async () => {
    const { updater, u, installProblem } = setup()
    updater.beforeQuit()
    await updater.check()
    updater.beforeQuit()
    expect(installProblem).not.toHaveBeenCalled()
    expect(u.autoInstallOnAppQuit).toBe(true)
  })
})

describe('scheduling', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  test('checks on launch and then every 6 hours', async () => {
    const { updater, u } = setup()
    await updater.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(u.checks).toBe(1)
    await vi.advanceTimersByTimeAsync(UPDATE_CHECK_INTERVAL_MS - 1)
    expect(u.checks).toBe(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(u.checks).toBe(2)
    await vi.advanceTimersByTimeAsync(UPDATE_CHECK_INTERVAL_MS)
    expect(u.checks).toBe(3)
    expect(UPDATE_CHECK_INTERVAL_MS).toBe(6 * 60 * 60 * 1000)
  })

  test('a second start neither checks again nor stacks another interval', async () => {
    const intervals: number[] = []
    const u = fakeUpdater()
    const updater = createUpdater({
      isPackaged: true,
      version: '1.0.0',
      load: async () => u,
      onState: () => undefined,
      installProblem: () => null,
      onMoved: () => undefined,
      setInterval: (fn, ms) => {
        intervals.push(ms)
        return setInterval(fn, ms)
      }
    })
    await updater.start()
    await updater.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(intervals).toEqual([UPDATE_CHECK_INTERVAL_MS])
    expect(u.checks).toBe(1)
    await vi.advanceTimersByTimeAsync(UPDATE_CHECK_INTERVAL_MS)
    expect(u.checks).toBe(2)
  })

  test('the scheduled check is skipped once an update is downloaded', async () => {
    const { updater, u } = setup()
    await updater.start()
    await vi.advanceTimersByTimeAsync(0)
    u.emit('update-downloaded', { version: '1.1.0' })
    await vi.advanceTimersByTimeAsync(UPDATE_CHECK_INTERVAL_MS)
    expect(u.checks).toBe(1)
  })

  test('a failed background check only warns', async () => {
    const { updater, u, warn } = setup()
    u.nextCheck = () => Promise.reject(new Error('offline'))
    await updater.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(warn).toHaveBeenCalledWith('HML update check failed: offline')
  })

  test('a dev build schedules nothing', async () => {
    const { updater, load } = setup(false)
    await updater.start()
    await vi.advanceTimersByTimeAsync(UPDATE_CHECK_INTERVAL_MS * 2)
    expect(load).not.toHaveBeenCalled()
  })
})

test('update channels are namespaced apart from the HML API', () => {
  expect(UPDATE_METHODS).toEqual(['getVersion', 'getState', 'check', 'restart'])
  expect(updateChannel('check')).toBe('hml:update:check')
})
