import type {
  NxTarget,
  AddCustomGameInput,
  CatInstallPlan,
  CatInstallResult,
  ConfigFile,
  CopyModsResult,
  CustomGameUpdate,
  GameDef,
  GameDetection,
  GhBlocked,
  GhInstallRequest,
  GhInstallResult,
  GhPrereleaseResult,
  GhReleaseChoice,
  GhUpdate,
  GhUpdateMode,
  DeploymentStatus,
  ImportResult,
  InstalledMod,
  LaunchMode,
  LaunchWarning,
  LaunchWatchResult,
  ModLogRead,
  ModUpdate,
  NxInstallResult,
  NxModDetail,
  NxQuery,
  NxSearchResult,
  NxStatus,
  NxUpdate,
  NxUser,
  ProfileManifest,
  SyncNowResult,
  Runner,
  Settings,
  ShareModDetail,
  SharePreview,
  TsInstallResult,
  TsDocKind,
  TsPackage,
  TsQuery,
  TsSearchResult,
  UpdateSummary
} from './types'
import type { ModDeps } from './modDeps'
import type { CatalogEntry, CatListResult, RepoStatus } from './ghCatalog'

export interface GameSummary extends GameDef {
  installDir: string | null
  /** Catalog ids of this game's loader packages, e.g. "BepInEx-BepInExPack". */
  loaderPackageIds: string[]
  /** Another entry for the same game is shown instead, so game lists leave this one out. */
  hidden?: boolean
}

export interface HmlApi {
  /** Installed games are listed before games that are not installed. */
  searchGames(query: string): Promise<GameSummary[]>
  /** One game by label, without searching Nexus Mods; null for an unknown label. */
  getGame(label: string): Promise<GameSummary | null>
  /** A readable accent colour (`#rrggbb`) taken from the game's cover; null for grey or no art. */
  getGameAccent(label: string): Promise<string | null>
  refreshCatalog(): Promise<void>
  setGamePath(label: string, dir: string | null): Promise<void>
  /** Folder dialog, then setGamePath. Null when cancelled. */
  pickGamePath(label: string): Promise<string | null>
  listProfiles(game: string): Promise<ProfileManifest[]>
  createProfile(game: string, name: string): Promise<ProfileManifest>
  renameProfile(game: string, id: string, name: string): Promise<void>
  /** Takes a Nexus mod off the profile's list of mods to install. */
  dismissPendingNexus(game: string, profileId: string, modId: number): Promise<void>
  /** A new profile named `name` with a copy of `id`'s mods and configs. */
  duplicateProfile(game: string, id: string, name: string): Promise<ProfileManifest>
  deleteProfile(game: string, id: string): Promise<void>
  /** Multi-select .zip dialog; installs with source kind 'local'. Cancel returns []. */
  installFromFile(game: string, profileId: string): Promise<InstalledMod[]>
  /** Installs dropped .zip files or mod folders (absolute paths) with source kind 'local'. */
  installFromPaths(game: string, profileId: string, paths: string[]): Promise<InstalledMod[]>
  setModEnabled(game: string, profileId: string, modId: string, enabled: boolean): Promise<void>
  uninstallMod(game: string, profileId: string, modId: string): Promise<void>
  /** Mod update counts from the last background check. */
  getUpdateSummary(): Promise<UpdateSummary>
  /** Records the renderer's own update count for a profile in the summary. */
  reportUpdateCount(game: string, profileId: string, count: number): Promise<void>
  /** The mod loader's log for a profile, from byte `from` on (0 reads its end). */
  readModLog(game: string, profileId: string, from: number): Promise<ModLogRead>
  /** Opens the log file in the system's text editor. */
  openModLog(game: string, profileId: string): Promise<void>
  /** The profile's mod config files. */
  listConfigs(game: string, profileId: string): Promise<ConfigFile[]>
  readConfig(game: string, profileId: string, path: string): Promise<string>
  writeConfig(game: string, profileId: string, path: string, text: string): Promise<void>
  /** Holds a Thunderstore or Nexus mod at its version (update checks skip it), or frees it. */
  setModHeld(game: string, profileId: string, modId: string, held: boolean): Promise<void>
  /**
   * Copies mods of `fromProfileId` into `profileId` (same game) at the same version, files and
   * config included. The target comes first so the follower lock applies to it.
   */
  copyModsToProfile(
    game: string,
    profileId: string,
    fromProfileId: string,
    modIds: string[]
  ): Promise<CopyModsResult>
  /** How the profile's mods depend on each other (Thunderstore metadata). */
  getModDeps(game: string, profileId: string): Promise<ModDeps>
  getLaunchWarnings(game: string, profileId: string): Promise<LaunchWarning[]>
  launch(game: string, profileId: string | null, mode: LaunchMode): Promise<void>
  /**
   * After a launch, polls (about every second, for up to two minutes) until one of the game's
   * exes is running. 'unknown' when HML can't detect the game's process.
   */
  waitForGame(game: string): Promise<LaunchWatchResult>
  /** Ends the game's running waitForGame with 'cancelled' (the game itself is left alone). */
  cancelWaitForGame(game: string): Promise<void>
  openProfileFolder(game: string, profileId: string): Promise<void>
  getSettings(): Promise<Settings>
  saveSettings(s: Settings): Promise<void>
  /** Absolute path of HML's per-game data dir (`<userData>/games`), for the Flatpak override. */
  getGamesDataDir(): Promise<string>
  tsSearch(game: string, q: TsQuery): Promise<TsSearchResult>
  tsRefresh(game: string): Promise<{ count: number; fetchedAt: string; stale: boolean }>
  tsGetPackage(game: string, fullName: string): Promise<TsPackage | null>
  /** A package version's README or CHANGELOG markdown from Thunderstore, or null if it has none. */
  tsGetDoc(fullName: string, version: string, kind: TsDocKind): Promise<string | null>
  tsInstall(
    game: string,
    profileId: string,
    fullName: string,
    version?: string
  ): Promise<TsInstallResult>
  tsCheckUpdates(game: string, profileId: string): Promise<ModUpdate[]>
  tsUpdate(game: string, profileId: string, modIds: string[]): Promise<TsInstallResult>
  /** Installs the latest (or the linked) release of a GitHub repo; may ask which file to use. */
  ghInstall(
    game: string,
    profileId: string,
    url: string,
    asset?: string,
    opts?: GhInstallRequest
  ): Promise<GhInstallResult>
  ghCheckUpdates(game: string, profileId: string): Promise<GhUpdate[]>
  /**
   * Asks the mod's source now for a newer version than the installed one; null when it is up to
   * date. Held and pinned mods are checked too.
   */
  checkModUpdate(game: string, profileId: string, modId: string): Promise<string | null>
  ghUpdate(game: string, profileId: string, modIds: string[]): Promise<InstalledMod[]>
  ghSetUpdateMode(game: string, profileId: string, modId: string, mode: GhUpdateMode): Promise<void>
  /** Saves the mod's pre-release setting and checks the mod (pinned mods aren't checked). */
  ghSetPrereleases(
    game: string,
    profileId: string,
    modId: string,
    on: boolean
  ): Promise<GhPrereleaseResult>
  /** A GitHub mod's published releases, newest first. */
  ghListReleases(game: string, profileId: string, modId: string): Promise<GhReleaseChoice[]>
  /** Installs one release of a GitHub mod; any but the newest holds it there (pinned). */
  ghInstallRelease(
    game: string,
    profileId: string,
    modId: string,
    tag: string
  ): Promise<InstalledMod>
  /** Saves (after verifying) or, with null/empty, removes the GitHub token. Never returns it. */
  ghSetToken(token: string | null): Promise<{ login: string | null }>
  ghTokenStatus(): Promise<{ set: boolean; encryptionAvailable: boolean }>
  /** The profile's GitHub mods whose repo or owner HML blocks: mod id → reason. */
  ghBlocked(game: string, profileId: string): Promise<GhBlocked>
  /** Persists a Nexus-only game (validated against Nexus Mods) so it can be opened like any game. */
  addNexusGame(domain: string): Promise<GameSummary>
  /** The game's Nexus domain (override, cache, or live lookup); null when not on Nexus Mods. */
  nxGetDomain(game: string): Promise<string | null>
  /** Sets (after validating) or, with null, clears the Nexus domain override for a game. */
  nxSetDomain(game: string, domain: string | null): Promise<void>
  /** Saves (after verifying) or, with null/empty, removes the Nexus Mods API key. Never returns it. */
  nxSetKey(key: string | null): Promise<NxUser | null>
  nxStatus(): Promise<NxStatus>
  /**
   * Signs in through Nexus Mods in the browser (OAuth). Resolves with the account once the
   * tokens are saved.
   */
  nxSignIn(): Promise<NxUser>
  /** Stops a sign-in that is waiting for the user. */
  nxCancelSignIn(): Promise<void>
  /** Makes HML the operating system's handler for `nxm://` links (only on the user's request). */
  nxRegisterHandler(): Promise<void>
  /**
   * Opens Nexus Mods file pages one after another in HML's own window, where "Mod Manager
   * Download" installs the file. Only nexusmods.com pages. Their downloads go to `target`'s
   * profile; without one, to the profile last shown for the file's game.
   */
  nxOpenPages(urls: string[], target?: NxTarget): Promise<void>
  nxSearch(game: string, q: NxQuery): Promise<NxSearchResult>
  nxGetMod(game: string, modId: number): Promise<NxModDetail>
  nxInstall(
    game: string,
    profileId: string,
    modId: number,
    fileId?: number
  ): Promise<NxInstallResult>
  nxCheckUpdates(game: string, profileId: string): Promise<NxUpdate[]>
  nxUpdate(game: string, profileId: string, modIds: string[]): Promise<NxInstallResult[]>
  /** Saves the profile as a `<name>.hml` file chosen in a save dialog; null when cancelled. */
  exportProfileFile(game: string, profileId: string): Promise<string | null>
  /** Uploads the profile and returns its share code plus how many local mods won't resolve for others. */
  shareProfile(game: string, profileId: string): Promise<{ code: string; localMods: number }>
  /** Publishes the profile under a new sync code that followers keep up to date. */
  createSyncCode(game: string, profileId: string): Promise<{ code: string; localMods: number }>
  /** Ends the profile's sync code for its followers; the profile stays as a normal one. */
  stopSync(game: string, profileId: string): Promise<void>
  /** Turns a followed profile into a normal one that no longer receives updates. */
  detachSync(game: string, profileId: string): Promise<void>
  /**
   * Follower: re-downloads the owner's revision and re-applies it, installing anything missing.
   * Owner: publishes now. Never throws; the result says what happened.
   */
  syncNow(game: string, profileId: string): Promise<SyncNowResult>
  /** The GitHub mod catalog for a game: cached up to 30 minutes, the cached copy when offline. */
  catList(game: string, force?: boolean): Promise<CatListResult>
  /** Raw README markdown of a catalog entry (raw.githubusercontent.com only, capped at 1 MB). */
  catReadme(game: string, key: string): Promise<string>
  /** The Worker's crawl status of `owner/repo`; null when unknown or unreachable. */
  catStatus(ownerRepo: string): Promise<RepoStatus | null>
  /**
   * What installing catalog mod `key` takes: its GitHub deps in install order (the mod last,
   * installed ones left out), Thunderstore deps, unavailable deps and owners to confirm.
   */
  catPlanInstall(game: string, profileId: string, key: string): Promise<CatInstallPlan>
  /**
   * Installs catalog mod `key` with its dependencies once every untrusted owner is among
   * `confirmedOwners` (saved as trusted); else installs nothing and names the owners to confirm.
   */
  catInstall(
    game: string,
    profileId: string,
    key: string,
    confirmedOwners: string[]
  ): Promise<CatInstallResult>
  /**
   * The catalog entry of installed GitHub mod `modId`, so a mod installed from a pasted link
   * can get its dependencies; null when the mod isn't in the game's catalog (or it can't load).
   */
  catEntryForMod(game: string, profileId: string, modId: string): Promise<CatalogEntry | null>
  /**
   * Reads a share code or a picked `.hml` file and holds it for importShare; null when the file
   * dialog is cancelled. r2modman codes and `.r2z` files import into `game`, the open game.
   */
  previewShare(
    input: ({ code: string } | { file: true }) & { game?: string }
  ): Promise<SharePreview | null>
  /**
   * Icons and descriptions for a preview's mods, in the order of its `mods`: null for a mod its
   * source couldn't describe (a local file, or offline).
   */
  shareModDetails(token: string): Promise<(ShareModDetail | null)[]>
  /** Rebuilds the previewed profile as a new profile; a blank name uses the shared profile's name. */
  importShare(token: string, name: string, folder?: string): Promise<ImportResult>
  /** Copies the profile's enabled mods into the game folder (deploy games), replacing any current deployment. */
  deployProfile(game: string, profileId: string): Promise<DeploymentStatus>
  /** Restores the game folder to how it was before the deployment. */
  removeDeployment(game: string): Promise<void>
  getDeployment(game: string): Promise<DeploymentStatus | null>
  /** Opens an https Thunderstore or GitHub link in the system browser; anything else throws. */
  openExternal(url: string): Promise<void>
  /** Detection for an installed Steam game (by `steam-<appid>` label) or an added custom game. */
  detectCustomGame(
    label: string
  ): Promise<{ displayName: string; folder: string; detection: GameDetection }>
  /** Folder dialog, then detection; null when cancelled. */
  pickCustomGameFolder(): Promise<{
    folder: string
    displayName: string
    detection: GameDetection
  } | null>
  /** Adds an installed Steam game or a game folder as a custom game. */
  addCustomGame(input: AddCustomGameInput): Promise<GameSummary>
  /** Renames a custom game, changes the loader new profiles get, or its runner. */
  updateCustomGame(label: string, patch: CustomGameUpdate): Promise<GameSummary>
  /** Forgets a custom game; its profiles stay on disk. Refused while mods are deployed. */
  removeCustomGame(label: string): Promise<void>
  /** Proton builds and Wine that can start a Windows game on Linux; empty on Windows. */
  listRunners(): Promise<Runner[]>
  /** Installs (or switches to) the game's chosen BepInEx in the profile from BepInEx's GitHub releases. */
  installLoader(game: string, profileId: string): Promise<InstalledMod>
  /** A hand-installed BepInEx in the game folder; null when there is none. */
  getManualLoader(game: string): Promise<{ entries: string[]; kept: boolean } | null>
  /** Moves it to HML's backup folder; returns that folder. */
  removeManualLoader(game: string): Promise<string>
  /** Remembers "Keep" for this game. */
  keepManualLoader(game: string): Promise<void>
  /**
   * Image dialog for a custom game's cover; null when cancelled. The token goes to addCustomGame
   * or updateCustomGame as `image`; the preview is a data: URL of the image.
   */
  pickCustomGameImage(): Promise<{ token: string; preview: string } | null>
  /** Icon URLs to try in order for each installed mod (by id); a mod without any is left out. */
  getModIcons(game: string, profileId: string): Promise<Record<string, string[]>>
  /** Whether the `hml` command-line tool is installed on PATH. */
  cliStatus(): Promise<CliShimStatus>
  /** Installs (or repairs) the `hml` command-line tool. */
  installCli(): Promise<CliShimStatus>
}

export interface CliShimStatus {
  /** Where the command lives; null when HML can't install one here (a dev build on macOS). */
  file: string | null
  installed: boolean
  /** The file exists but starts a different HML (moved, or another build). */
  stale: boolean
  /** The command's folder is on PATH, so `hml` works by name. */
  onPath: boolean
}

// `satisfies` makes the compiler reject a missing or unknown method name.
const METHOD_TABLE = {
  searchGames: true,
  getGame: true,
  getGameAccent: true,
  refreshCatalog: true,
  setGamePath: true,
  pickGamePath: true,
  listProfiles: true,
  createProfile: true,
  renameProfile: true,
  dismissPendingNexus: true,
  duplicateProfile: true,
  deleteProfile: true,
  installFromFile: true,
  installFromPaths: true,
  setModEnabled: true,
  uninstallMod: true,
  getModDeps: true,
  setModHeld: true,
  copyModsToProfile: true,
  listConfigs: true,
  readModLog: true,
  getUpdateSummary: true,
  reportUpdateCount: true,
  openModLog: true,
  readConfig: true,
  writeConfig: true,
  getLaunchWarnings: true,
  launch: true,
  waitForGame: true,
  cancelWaitForGame: true,
  openProfileFolder: true,
  getSettings: true,
  saveSettings: true,
  getGamesDataDir: true,
  tsSearch: true,
  tsRefresh: true,
  tsGetPackage: true,
  tsGetDoc: true,
  tsInstall: true,
  tsCheckUpdates: true,
  tsUpdate: true,
  ghInstall: true,
  ghCheckUpdates: true,
  checkModUpdate: true,
  ghUpdate: true,
  ghSetUpdateMode: true,
  ghSetPrereleases: true,
  ghListReleases: true,
  ghInstallRelease: true,
  ghSetToken: true,
  ghTokenStatus: true,
  ghBlocked: true,
  addNexusGame: true,
  nxGetDomain: true,
  nxSetDomain: true,
  nxSetKey: true,
  nxStatus: true,
  nxSignIn: true,
  nxCancelSignIn: true,
  nxRegisterHandler: true,
  nxOpenPages: true,
  nxSearch: true,
  nxGetMod: true,
  nxInstall: true,
  nxCheckUpdates: true,
  nxUpdate: true,
  exportProfileFile: true,
  shareProfile: true,
  createSyncCode: true,
  stopSync: true,
  detachSync: true,
  syncNow: true,
  catList: true,
  catReadme: true,
  catStatus: true,
  catPlanInstall: true,
  catInstall: true,
  catEntryForMod: true,
  previewShare: true,
  shareModDetails: true,
  importShare: true,
  deployProfile: true,
  removeDeployment: true,
  getDeployment: true,
  openExternal: true,
  detectCustomGame: true,
  pickCustomGameFolder: true,
  addCustomGame: true,
  updateCustomGame: true,
  removeCustomGame: true,
  listRunners: true,
  installLoader: true,
  getManualLoader: true,
  removeManualLoader: true,
  keepManualLoader: true,
  pickCustomGameImage: true,
  getModIcons: true,
  cliStatus: true,
  installCli: true
} satisfies Record<keyof HmlApi, true>

export const HML_METHODS = Object.keys(METHOD_TABLE) as (keyof HmlApi)[]

export function channel(method: keyof HmlApi): string {
  return `hml:${method}`
}

/** The window's own controls, for the titlebar HML draws in place of the system frame. */
export interface WindowApi {
  minimize(): Promise<void>
  /** Maximizes, or restores a maximized window. */
  toggleMaximize(): Promise<void>
  close(): Promise<void>
  isMaximized(): Promise<boolean>
  /** Edit commands for the right-click menu, run on whatever has focus in the page. */
  cut(): Promise<void>
  copy(): Promise<void>
  paste(): Promise<void>
  selectAll(): Promise<void>
}

const WINDOW_METHOD_TABLE = {
  minimize: true,
  toggleMaximize: true,
  close: true,
  isMaximized: true,
  cut: true,
  copy: true,
  paste: true,
  selectAll: true
} satisfies Record<keyof WindowApi, true>

export const WINDOW_METHODS = Object.keys(WINDOW_METHOD_TABLE) as (keyof WindowApi)[]

export function windowChannel(method: keyof WindowApi): string {
  return `hml:window:${method}`
}

/** Main sends this with a boolean whenever the window is maximized or restored. */
export const WINDOW_MAXIMIZED_EVENT = 'hml:window-maximized'

/** Where HML's own auto-update (electron-updater) is; main pushes it on every change. */
export type UpdateState =
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'none' }
  | { status: 'downloading'; version: string; percent: number | null }
  | { status: 'downloaded'; version: string }
  /** `ready`: the version of a downloaded update that a restart can still install. */
  | { status: 'error'; message: string; ready?: string }

export type UpdateCheckResult = { ok: true } | { ok: false; error: string }

/** What HML runs on: Electron, or KarUI, the Electron-compatible runtime of its beta. */
export type Engine = 'karui' | 'electron'

/** HML's own updates, separate from mod updates. */
export interface UpdateApi {
  /** HML's version (app.getVersion()). */
  getVersion(): Promise<string>
  getState(): Promise<UpdateState>
  /** A manual check; in a dev build it answers without checking. */
  check(): Promise<UpdateCheckResult>
  /**
   * Quits and installs a downloaded update; does nothing before one is downloaded. An update that
   * can't be installed now gives the error state instead.
   */
  restart(): Promise<void>
}

const UPDATE_METHOD_TABLE = {
  getVersion: true,
  getState: true,
  check: true,
  restart: true
} satisfies Record<keyof UpdateApi, true>

export const UPDATE_METHODS = Object.keys(UPDATE_METHOD_TABLE) as (keyof UpdateApi)[]

export function updateChannel(method: keyof UpdateApi): string {
  return `hml:update:${method}`
}

/** Main sends this with the UpdateState whenever it changes. */
export const UPDATE_STATE_EVENT = 'hml:update-state'

/** Electron wraps handler errors as "Error invoking remote method 'ch': Error: msg". */
export function stripIpcErrorPrefix(message: string): string {
  return message.replace(/^Error invoking remote method '[^']*': (?:\w*Error: )?/, '')
}
