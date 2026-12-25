import { useStore } from '../store'
import { openMarkdownLink } from './markdownLink'

/**
 * KarUI: renders a mod's README or changelog with the host's `karui-markdown` element, which
 * draws only a README-safe subset of HTML and never navigates; clicked links come to onLinkClick.
 */
export function Markdown({ source }: { source: string }): React.JSX.Element {
  const toast = useStore((s) => s.toast)
  return <karui-markdown source={source} onLinkClick={(e) => openMarkdownLink(e.href, toast)} />
}
