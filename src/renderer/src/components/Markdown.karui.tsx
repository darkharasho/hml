import { useStore } from '../store'
import type { ReadmeBase } from '../readmeBase'
import { openMarkdownLink } from './markdownLink'

/**
 * KarUI: renders a mod's README or changelog with the host's `karui-markdown` element, which
 * draws only a README-safe subset of HTML and never navigates; clicked links come to onLinkClick.
 */
export function Markdown({
  source,
  base
}: {
  source: string
  base?: ReadmeBase | null
}): React.JSX.Element {
  const toast = useStore((s) => s.toast)
  return (
    <karui-markdown
      source={source}
      base={base?.base}
      linkBase={base?.linkBase}
      onLinkClick={(e) => openMarkdownLink(e.href, toast)}
    />
  )
}
