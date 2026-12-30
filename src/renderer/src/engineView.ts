// What the renderer shows differently on KarUI (`window.hmlEngine`).
import type { Engine } from '../../shared/ipc'

/** HML's name and version, saying when this is the KarUI beta, so a report names the engine. */
export function versionLabel(version: string | null, engine: Engine): string {
  if (!version) return 'HML'
  return engine === 'karui' ? `HML v${version} KarUI beta` : `HML v${version}`
}

/** KarUI has no Nexus window: download pages always open in the browser. */
export function showsBrowserSetting(engine: Engine): boolean {
  return engine !== 'karui'
}
