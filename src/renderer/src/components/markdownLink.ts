import { api } from '../api'
import type { ToastKind } from '../store'

/**
 * Opens a README link outside the app. Only absolute http(s) links are followed; HML opens
 * Thunderstore, GitHub and Nexus links directly and copies anything else.
 */
export function openMarkdownLink(
  href: string,
  toast: (kind: ToastKind, message: string) => void
): void {
  if (!/^https?:\/\//i.test(href)) return
  api.openExternal(href).catch(() => {
    navigator.clipboard.writeText(href).then(
      () => toast('info', 'HML only opens Thunderstore, GitHub and Nexus links. Copied it.'),
      () => toast('error', 'HML only opens Thunderstore, GitHub and Nexus links.')
    )
  })
}
