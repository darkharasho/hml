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

/**
 * Whether a free account's Nexus pages open in the browser, not in HML's window: always on KarUI,
 * and by the setting on Electron.
 */
export function pagesOpenInBrowser(engine: Engine, setting: boolean): boolean {
  return !showsBrowserSetting(engine) || setting
}

/** The tooltip of one Nexus mod's Install button. */
export function installNexusTitle(inBrowser: boolean): string {
  return inBrowser
    ? 'Opens its page in your browser. If HML handles Nexus download links, "Mod Manager Download" there installs it into the profile you have open.'
    : "Opens its page in HML's Nexus Mods window. The download installs here."
}

/** The tooltip of Install all from Nexus. */
export function installAllNexusTitle(inBrowser: boolean): string {
  return inBrowser
    ? 'Opens the pages in your browser. If HML handles Nexus download links, "Mod Manager Download" there installs into the profile you have open.'
    : "Opens each page in HML's Nexus Mods window. The downloads install here."
}
