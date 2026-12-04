import type { CatalogEntry } from './ghCatalog'

export interface InstallRule {
  route: string
  defaultFileExtensions: string[]
  trackingMethod: 'subdir' | 'none' | 'state' | 'package-zip' | string
  subRoutes: InstallRule[]
  isDefaultLocation: boolean
}

export type LoaderChoice = 'bepinex5' | 'bepinex6-mono' | 'bepinex6-il2cpp' | 'none'
export type Runner = { kind: 'proton'; name: string; path: string } | { kind: 'wine' }
export interface CustomGameInfo {
  source: 'steam' | 'folder'
  loaderChoice: LoaderChoice
  /** Folder games on Linux: how HML starts the exe. null = none chosen/found. */
  runner?: Runner | null
  /** False only for an installed Steam game shown in search that isn't added yet. */
  added: boolean
  /** The user chose a cover image for the game (it is the game's iconUrl). */
  image?: boolean
}
export interface GameDetection {
  exeName: string | null
  dataFolderName: string
  engine: 'unity-mono' | 'unity-il2cpp' | 'unknown'
  /** No Windows .exe in the folder (a native Linux build). */
  nativeLinux: boolean
  suggested: LoaderChoice
}
export type AddCustomGameInput =
  | {
      source: 'steam'
      steamAppId: string
      loaderChoice: LoaderChoice
      displayName?: string
      /** A pickCustomGameImage token: the image becomes the game's cover. */
      image?: string
    }
  | {
      source: 'folder'
      folder: string
      displayName: string
      loaderChoice: LoaderChoice
      runner?: Runner | null
      image?: string
    }
export interface CustomGameUpdate {
  displayName?: string
  loaderChoice?: LoaderChoice
  runner?: Runner | null
  /** A pickCustomGameImage token sets the cover image; null removes it. */
  image?: string | null
}
export interface GhTrack {
  major: number
  prerelease: boolean
}
export interface HmlCustomGame {
  source: 'steam' | 'folder'
  displayName: string
  steamAppId: string | null
  loaderChoice: LoaderChoice
}

export interface GameDef {
  label: string
  displayName: string
  steamAppId: string | null
  steamFolderName: string
  exeNames: string[]
  dataFolderName: string
  loader: string
  installRules: InstallRule[]
  packageIndex: string | null
  searchStrings: string[]
  iconUrl: string | null
  /** More cover URLs to try, in order, when iconUrl fails to load. */
  iconFallbacks?: string[]
  /** Wide banner art URLs to try in order (Steam games), shown behind the launch bar. */
  heroUrls?: string[]
  supported: boolean
  /** Nexus-only search results: the game's mod count on Nexus Mods. */
  nexusModCount?: number
  /** Deploy games: the game-relative folder mods deploy into (e.g. `Data`). Unset is the game folder. */
  deployRoot?: string
  custom?: CustomGameInfo
}

export interface ModloaderPackage {
  packageId: string
  rootFolder: string
  loader: string
}

export interface Catalog {
  games: GameDef[]
  modloaderPackages: ModloaderPackage[]
  fetchedAt: string
}

export interface Settings {
  gamePathOverrides: Record<string, string>
  steamRootOverride: string | null
  lastGame: string | null
  lastProfile: Record<string, string>
  nexusDomainOverrides: Record<string, string>
  /** Game labels whose manual loader install the user chose to keep. */
  manualLoaderKept: string[]
  /** Tint the app with each game's colour and show its banner art. */
  gameColors: boolean
  /** Show a system notification when the background check finds mod updates. */
  updateNotifications: boolean
  /** Game labels the user starred, in the order they were added. */
  favoriteGames: string[]
  /** Open free accounts' Nexus Mods download pages in the browser instead of HML's own window. */
  nexusPagesInBrowser: boolean
  /** GitHub owners whose catalog mods the user already agreed to install from. */
  trustedCatalogOwners: string[]
}

export type ModSource =
  | { kind: 'thunderstore'; fullName: string }
  | { kind: 'github'; owner: string; repo: string; tag: string; asset: string; sha256: string }
  | { kind: 'nexus'; domain: string; modId: number; fileId: number }
  | { kind: 'local'; fileName: string; sha256: string }

export interface InstalledMod {
  id: string
  name: string
  version: string
  source: ModSource
  enabled: boolean
  /** Paths relative to the profile dir, posix separators. */
  files: string[]
  disableable: string[]
  installedAt: string
  /** Set only on github-source mods. */
  github?: GhModConfig
  /**
   * Thunderstore packages (fullNames) this mod stands in for: a GitHub install that replaced a
   * Thunderstore copy, or a raw loader release. Dependencies on them count as satisfied.
   */
  provides?: string[]
  /**
   * Kept at this version: update checks skip it. Thunderstore and Nexus mods; GitHub mods use
   * their update mode ('pinned') instead.
   */
  held?: true
}

/** Installed GitHub mods whose repo or owner HML blocks: mod id → the block's reason. */
export type GhBlocked = Record<string, string>

/** What installing a GitHub catalog mod takes. */
export interface CatInstallPlan {
  /** GitHub mods to install, each after its dependencies, the target last; installed ones omitted. */
  mods: CatalogEntry[]
  /** Thunderstore dependency strings (`Owner-Name-1.2.3`) of the target and its GitHub deps. */
  thunderstore: string[]
  /** Nexus dependency strings (`nexus:domain/mod/file`) the profile doesn't have yet. */
  nexus: string[]
  /** Dependency strings that can't be resolved: unparseable, unlisted, ambiguous or blocked. */
  unavailable: string[]
  /** Owners among `mods` the user hasn't agreed to install from yet. */
  untrustedOwners: string[]
}

export type CatInstallResult =
  | {
      kind: 'installed'
      installed: InstalledMod[]
      /** Nexus dependencies HML couldn't download itself, now listed in the profile to install. */
      pendingNexus: PendingNexusMod[]
    }
  | { kind: 'needs-confirm'; owners: string[] }
  | { kind: 'blocked'; reason: string }

/** What copyModsToProfile did. */
export interface CopyModsResult {
  /** Ids copied, in the order asked. */
  copied: string[]
  /** Of those, the ones that replaced a copy the target already had. */
  replaced: string[]
  /** Config files copied because the target had none at that path. */
  configs: number
}

/** Mod updates found by the background check: game label → profile id → count (no zeros). */
export type UpdateSummary = Record<string, Record<string, number>>

/** A read of the mod loader's log, from readModLog. */
export interface ModLogRead {
  /** The log's path; null when HML doesn't know where the game's loader logs. */
  file: string | null
  size: number
  /** Pass as `from` to get what was written after this read. */
  next: number
  /** Complete lines only. */
  text: string
  /** The text starts the view over: a first read, or the game started a new log. */
  reset: boolean
}

/** A mod's settings file in a profile. */
export interface ConfigFile {
  /** Relative to the profile folder, posix separators. */
  path: string
  size: number
  modifiedAt: string
}

export type ProfileSync =
  | {
      role: 'owner'
      code: string
      revision: number
      digest: string
      pending?: true
      orphaned?: true
    }
  | {
      role: 'follower'
      code: string
      revision: number
      behind?: true
      manual?: { name: string; url: string }[]
      /** How many mods the owner's revision lists, local ones included. */
      total?: number
      /** The owner's local mods: listed in the revision but never synced. */
      local?: string[]
      /** The owner's synced mods this profile doesn't have at the owner's version. */
      missing?: string[]
    }

/** What a sync is doing right now; not saved. */
export type SyncProgress =
  | { phase: 'checking' }
  /** The owner published a newer revision; HML is fetching it before applying. */
  | { phase: 'updating'; revision: number }
  | { phase: 'applying'; done: number; total: number; current?: string }
  /** A newer revision is downloaded but waits for the game to close. */
  | { phase: 'held'; revision: number }

/** The result of a Sync now, for a toast. */
export interface SyncNowResult {
  message: string
  tone: 'ok' | 'warn'
}

export interface SyncChangeSummary {
  added: number
  removed: number
  updated: number
  enabled: number
  disabled: number
  configs: number
}

export interface ProfileManifest {
  formatVersion: 1
  id: string
  name: string
  game: string
  createdAt: string
  mods: InstalledMod[]
  sync?: ProfileSync
  /** Nexus mods an import couldn't download itself; each goes once that mod is installed. */
  pendingNexus?: PendingNexusMod[]
}

/** A Nexus file waiting to be installed from its page in HML's Nexus window. */
export interface PendingNexusMod {
  name: string
  version: string
  domain: string
  modId: number
  fileId: number
}

export interface HmlExportMod {
  source: ModSource
  version: string
  enabled: boolean
  /** Display name only; optional when reading. */
  name?: string
  /** Thunderstore packages the mod stands in for (InstalledMod.provides); optional when reading. */
  provides?: string[]
  /** A GitHub mod that follows pre-releases; written only when true, absent is off. */
  prereleases?: boolean
  /** A GitHub mod's update mode; absent on older codes, which share imports read as auto. */
  updateMode?: GhUpdateMode
  /** The sharer held this mod at its version (shares only; written only when true). */
  held?: boolean
}

/** The export.json inside a .hml profile file. */
export interface HmlExport {
  formatVersion: 1
  game: string
  profileName: string
  mods: HmlExportMod[]
  customGame?: HmlCustomGame
}

export interface SharePreview {
  token: string
  game: string
  gameName: string
  profileName: string
  mods: { name: string; version: string; kind: ModSource['kind'] }[]
  configFiles: number
  needsFolder?: boolean
  /** Set for an r2modman code or file, which doesn't say its game: it imports into `game`. */
  fromR2modman?: true
  /** The code is a sync code: importing makes a follower profile. */
  sync?: true
  /** This sync code is already followed by this profile. */
  existing?: { game: string; profileId: string }
}

/** What an import preview shows of a shared mod beyond its name: looked up from its source. */
export interface ShareModDetail {
  iconUrl: string | null
  description: string
}

export interface UnresolvedMod {
  name: string
  version: string
  kind: ModSource['kind']
  reason: string
  url?: string
  /** A Nexus file that can still be installed from its page, so the profile lists it. */
  nexusFile?: { domain: string; modId: number; fileId: number }
}

export interface ImportResult {
  game: string
  profile: ProfileManifest
  installed: number
  unresolved: UnresolvedMod[]
  warnings: string[]
  /** The Nexus files the new profile lists to install from their pages. */
  pendingNexus: PendingNexusMod[]
}

export type LaunchMode = 'modded' | 'vanilla'

/**
 * How waiting for a launched game ended: seen running, not seen in time, not detectable,
 * stopped by the user (or a new wait), or the program HML started exited first.
 */
export type LaunchWatchResult = 'running' | 'timeout' | 'unknown' | 'cancelled' | 'exited'

/** Codes returned by getLaunchWarnings. Blockers stop a modded launch; the rest are advice. */
export type LaunchWarning =
  | 'game-not-found'
  | 'loader-unsupported'
  | 'no-bepinex'
  | 'no-shimloader'
  | 'no-melonloader'
  | 'no-lovely'
  | 'no-returnofmodding'
  | 'proton-first-run'
  | 'steam-not-found'
  | 'flatpak-filesystem'
  | 'native-linux-unsupported'
  | 'loader-mismatch'
  | 'no-runner'
export type DoorstopVersion = 3 | 4

export interface TsVersion {
  version: string // version_number
  dependencies: string[] // "Owner-Name-x.y.z"
  downloadUrl: string
  downloads: number
  fileSize: number
  dateCreated: string
}
/** A Thunderstore package version's document: its README or CHANGELOG. */
export type TsDocKind = 'readme' | 'changelog'

export interface TsPackage {
  fullName: string // "Owner-Name"
  owner: string
  name: string
  description: string // from newest version
  iconUrl: string // from newest version
  websiteUrl: string // from newest version, '' if none
  packageUrl: string
  categories: string[]
  rating: number
  totalDownloads: number // sum over kept versions
  dateUpdated: string
  isPinned: boolean
  isDeprecated: boolean
  nsfw: boolean
  versions: TsVersion[] // newest first, only is_active versions
}
export type TsSort = 'top' | 'downloads' | 'updated' | 'name'
export interface TsQuery {
  text: string
  categories: string[] // package must have every listed category
  sort: TsSort
  includeDeprecated: boolean
  includeNsfw: boolean
  offset: number
  limit: number // clamped to 1..100
}
export interface TsSearchResult {
  items: TsPackage[]
  total: number
  categories: string[] // all categories in the community, sorted
  fetchedAt: string
  stale: boolean // true when the refresh failed and cached data is shown
}
export interface TsInstallResult {
  installed: InstalledMod[]
  skipped: string[] // fullNames already satisfied
  missing: string[] // dependency strings not found in the index
  replaced?: string[] // ids of local or GitHub mods superseded by the Thunderstore copy
  enabled?: string[] // fullNames of disabled dependencies that were turned back on
}
export interface ModUpdate {
  modId: string
  fullName: string
  current: string
  latest: string
}
export type GhUpdateMode = 'auto' | 'notify' | 'pinned'
export interface GhModConfig {
  updateMode: GhUpdateMode
  /** Saved when the user picked the asset; `{version}` stands for version-like parts. */
  assetPattern: string | null
  track?: GhTrack
  /** Follow pre-releases too (absent is off). Not used with a track. */
  prereleases?: boolean
  /** True when the installed release is a GitHub pre-release; absent otherwise and on old installs. */
  installedPrerelease?: boolean
  /** The installed pre-release's publish date, set with installedPrerelease. */
  installedPublishedAt?: string
  /**
   * Installed from the GitHub catalog: update checks refresh assetPattern from the cached catalog
   * entry. Absent on URL installs, whose pattern comes from the file the user picked.
   */
  catalog?: true
}
/** What turning a GitHub mod's pre-releases on or off found. */
export interface GhPrereleaseResult {
  /** The update turning it on revealed (not installed yet); null when none or when off. */
  update: GhUpdate | null
  /** Off, and the repo only publishes pre-releases: the mod won't update until a stable one. */
  prereleaseOnly?: true
}
/** Options of an Add from GitHub install. */
export interface GhInstallRequest {
  /** Install and follow the newest release even when it is a pre-release. */
  prereleases?: boolean
  /** In a repo that publishes several mods, the one to install: its tag prefix (a GhModChoice). */
  tagPrefix?: string
}
/** One of the mods a monorepo publishes, told apart by the name before the version in its tags. */
export interface GhModChoice {
  /** The tag prefix, e.g. `infinite-energy` for `infinite-energy-v0.1.0`. */
  prefix: string
  /** Its newest release's tag and name. */
  tag: string
  name: string
}
/** A release offered by a GitHub mod's Change version dialog. */
export interface GhReleaseChoice {
  tag: string
  name: string
  prerelease: boolean
  publishedAt: string
  /** The release the mod has installed now. */
  installed: boolean
  /** The release has a file matching the one the mod uses. */
  hasAsset: boolean
}
export interface GhAsset {
  name: string
  size: number
}
export type GhInstallResult =
  | { kind: 'installed'; mod: InstalledMod; replaced: string[] }
  | { kind: 'choose-asset'; owner: string; repo: string; tag: string; assets: GhAsset[] }
  /** The repo publishes several mods (by tag prefix); nothing was installed. */
  | { kind: 'choose-mod'; owner: string; repo: string; mods: GhModChoice[] }
  /** Pre-releases were off and the repo publishes nothing else; nothing was installed. */
  | { kind: 'prerelease-only'; owner: string; repo: string }
export interface GhUpdate {
  modId: string
  owner: string
  repo: string
  current: string // installed tag
  latest: string // latest tag
  mode: GhUpdateMode
}
export type NxSort = 'relevance' | 'downloads' | 'endorsements' | 'updated' | 'name'
export interface NxQuery {
  text: string
  sort: NxSort
  includeAdult: boolean
  offset: number
  limit: number // clamped 1..50
}
export interface NxMod {
  modId: number
  name: string
  summary: string
  author: string
  version: string
  pictureUrl: string | null
  thumbnailUrl: string | null
  downloads: number
  endorsements: number
  updatedAt: string
  adultContent: boolean
}
export interface NxSearchResult {
  items: NxMod[]
  total: number
}
export type NxFileCategory =
  'MAIN' | 'UPDATE' | 'OPTIONAL' | 'OLD_VERSION' | 'MISCELLANEOUS' | 'REMOVED' | 'ARCHIVED'
export interface NxFile {
  fileId: number
  name: string
  version: string
  category: NxFileCategory
  sizeBytes: number // falls back to size*1024
  date: number
}
export interface NxModDetail {
  domain: string
  mod: NxMod
  files: NxFile[] // MAIN/UPDATE/OPTIONAL/MISCELLANEOUS, newest first
}
export interface NxUser {
  name: string
  isPremium: boolean
}
export interface NxStatus {
  set: boolean
  encryptionAvailable: boolean
  user: NxUser | null
  /** Whether "Sign in with Nexus Mods" is available (HML has an OAuth client id). */
  signIn: boolean
  handler: 'registered' | 'not-registered' | 'unavailable'
}
/** The game and profile a Nexus download from HML's window installs into. */
export interface NxTarget {
  game: string
  profileId: string
}

export type NxInstallResult =
  | { kind: 'installed'; mod: InstalledMod; replaced: string[] }
  | { kind: 'open-website'; url: string }
export interface NxUpdate {
  modId: string
  domain: string
  nexusModId: number
  current: string
  latest: string
  latestFileId: number
}
export interface DeploymentStatus {
  profileId: string
  profileName: string | null
  files: number
  deployedAt: string
}
export type HmlEvent =
  | { type: 'progress'; message: string; done: number; total: number }
  | {
      type: 'github-updated'
      game: string
      profileId: string
      mods: { name: string; tag: string }[]
    }
  | {
      type: 'nexus-installed'
      game: string
      profileId: string
      mod: { name: string; version: string }
    }
  | { type: 'nexus-failed'; message: string }
  | {
      type: 'sync-applied'
      game: string
      profileId: string
      profileName: string
      changes: SyncChangeSummary
      manual: { name: string; url: string }[]
    }
  | { type: 'sync-ended'; game: string; profileId: string; profileName: string }
  | { type: 'sync-state'; game: string; profileId: string }
  /** A sync's live progress; null when it's idle again. */
  | { type: 'sync-progress'; game: string; profileId: string; progress: SyncProgress | null }
  | { type: 'sync-error'; game: string; profileId: string; message: string }
  /** Mod update counts from the background check (or a profile's own check). */
  | { type: 'update-summary'; summary: UpdateSummary }
  /** The `hml` command line changed a profile (installed, removed or toggled a mod). */
  | { type: 'cli-changed'; game: string; profileId: string; message: string }
  /** A notification was clicked: show this profile. */
  | { type: 'open-profile'; game: string; profileId: string }
  /** Notify-mode GitHub mods with a release not announced before this session. */
  | { type: 'github-updates-available'; game: string; profileId: string; count: number }
