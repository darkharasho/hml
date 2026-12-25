import type { RefCallback } from 'react'

/** Anything that can be made inert (an HTMLElement, or a fake in tests). */
export interface InertTarget {
  inert: boolean
}

/** The page the modals sit on. */
export interface ModalHost {
  /** The elements a modal covers, looked up fresh. */
  covers(): Iterable<InertTarget>
  /** Calls `onChange` whenever elements are added or removed, until the returned stop runs. */
  watch(onChange: () => void): () => void
}

/**
 * Keeps track of open modals, innermost last. A native showModal() would make everything else
 * inert, the titlebar's window buttons included, so the app marks what modals cover inert itself:
 * every covered element (also ones mounted while a modal is open) and any modal under the top one.
 */
export function createModalLayers(host: ModalHost): {
  open(layer: InertTarget): void
  close(layer: InertTarget): void
  isTop(layer: InertTarget): boolean
  anyOpen(): boolean
} {
  const layers: InertTarget[] = []
  let stopWatching: (() => void) | null = null

  function sync(): void {
    const anyOpen = layers.length > 0
    for (const el of host.covers()) if (el.inert !== anyOpen) el.inert = anyOpen
    layers.forEach((layer, i) => {
      layer.inert = i !== layers.length - 1
    })
  }

  return {
    open(layer) {
      layers.push(layer)
      stopWatching ??= host.watch(sync)
      sync()
    },
    close(layer) {
      const i = layers.indexOf(layer)
      if (i >= 0) layers.splice(i, 1)
      if (layers.length === 0) {
        stopWatching?.()
        stopWatching = null
      }
      sync()
    },
    isTop: (layer) => layers[layers.length - 1] === layer,
    anyOpen: () => layers.length > 0
  }
}

/**
 * The page the app uses (Electron and KarUI alike): covered elements register themselves, see
 * useInertUnderModal, so nothing queries the DOM or observes it.
 */
export function registryModalHost(): ModalHost & { register(el: InertTarget): () => void } {
  const covered = new Set<InertTarget>()
  const watchers = new Set<() => void>()
  const changed = (): void => watchers.forEach((cb) => cb())
  return {
    covers: () => covered,
    watch(onChange) {
      watchers.add(onChange)
      return () => void watchers.delete(onChange)
    },
    register(el) {
      covered.add(el)
      changed()
      return () => {
        covered.delete(el)
        changed()
      }
    }
  }
}

const appHost = registryModalHost()
/** The app's open modals. */
export const modalLayers = createModalLayers(appHost)
const inertUnderModal: RefCallback<HTMLElement> = (el) => (el ? appHost.register(el) : undefined)
/** A ref for an element modals cover: inert while one is open, also when mounted under it. */
export function useInertUnderModal(): RefCallback<HTMLElement> {
  return inertUnderModal
}

/** Covered elements by attribute, changes from a MutationObserver on <body>. Kept for tests. */
export function domModalHost(doc: Document): ModalHost {
  return {
    covers: () => doc.querySelectorAll<HTMLElement>('[data-inert-under-modal]'),
    watch(onChange) {
      // Setting `inert` is an attribute change, so it doesn't trigger this observer again.
      const observer = new MutationObserver(onChange)
      observer.observe(doc.body, { childList: true, subtree: true })
      return () => observer.disconnect()
    }
  }
}
