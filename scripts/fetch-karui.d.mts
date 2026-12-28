/** karui.json: the KarUI build releases use, and which engine two of the update channels offer. */
export interface KaruiConfig {
  version: string
  sha256: { linux: string; win: string }
  /** The KarUI CI run that karui-test-build.yml takes `sha256.win` from; 0 for none. */
  ciRun?: number
  defaultEngine: string
  karuiChannelEngine: string
}
export interface FetchOptions {
  config: KaruiConfig
  platform: string
  out: string
  /** A local archive to use instead of the download. */
  archive?: string
  fetch?: typeof globalThis.fetch
  maxBytes?: number
}
export function fetchKarui(options: FetchOptions): Promise<void>
