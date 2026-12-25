/**
 * Where a README's relative images and links point. Both Markdown renderers (react-dom's
 * Markdown.tsx and KarUI's `karui-markdown`) resolve against these the same way: by standard
 * URL resolution, http(s) results only; an absolute or protocol-relative target is left alone.
 */
export interface ReadmeBase {
  /** Relative image sources resolve against this (the raw file host for GitHub). */
  base: string
  /** Relative link targets resolve against this (the github.com blob view). */
  linkBase: string
}

/**
 * The bases of a catalog README at `https://raw.githubusercontent.com/<owner>/<repo>/<ref>/<path>`:
 * images from the raw directory, links to the same directory's github.com blob view. Null for
 * any other URL.
 */
export function githubReadmeBase(readmeUrl: string | undefined): ReadmeBase | null {
  if (!readmeUrl) return null
  let u: URL
  try {
    u = new URL(readmeUrl)
  } catch {
    return null
  }
  if (u.protocol !== 'https:' || u.hostname !== 'raw.githubusercontent.com') return null
  const [owner, repo, ref, ...path] = u.pathname.split('/').filter(Boolean)
  if (!owner || !repo || !ref || path.length === 0) return null
  const dir = path
    .slice(0, -1)
    .map((s) => `${s}/`)
    .join('')
  return {
    base: `https://raw.githubusercontent.com/${owner}/${repo}/${ref}/${dir}`,
    linkBase: `https://github.com/${owner}/${repo}/blob/${ref}/${dir}`
  }
}

/**
 * `target` resolved against `base` when it is a relative reference; otherwise unchanged (an
 * absolute URL, a protocol-relative one, a fragment-only `#x` (it means the page being
 * rendered, which the base is not), or a base that is not http(s)).
 */
export function resolveAgainst(base: string | undefined, target: string): string {
  if (!base || !/^https?:\/\/[^/]/i.test(base.trim())) return target
  const t = [...target.trim()].filter((c) => c.charCodeAt(0) > 0x1f && c !== '\x7f').join('')
  if (t.startsWith('#') || /^[/\\]{2}/.test(t) || /^[a-z][a-z0-9+.-]*:/i.test(t) || t === '')
    return target
  try {
    return new URL(t, base.trim()).href
  } catch {
    return target
  }
}

/** The part of a DOM node the README rewrite touches (so it can be tested without a DOM). */
export interface AttrNode {
  tagName: string
  getAttribute(name: string): string | null
  setAttribute(name: string, value: string): void
}

/** Rewrites a sanitized `img` src and `a` href to be absolute against `base`. */
export function resolveNode(node: AttrNode, base: ReadmeBase | null | undefined): void {
  const src = node.tagName === 'IMG' && node.getAttribute('src')
  if (src) node.setAttribute('src', resolveAgainst(base?.base, src))
  const href = node.tagName === 'A' && node.getAttribute('href')
  if (href) node.setAttribute('href', resolveAgainst(base?.linkBase ?? base?.base, href))
}
