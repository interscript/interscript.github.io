// Shared post discovery for the NewsML-G2 emitter and its tests.
//
// newsmlg2's loader reads `description`/`excerpt` from YAML frontmatter;
// interscript's posts carry their metadata in the AsciiDoc document header,
// so an `:description:` attribute supplies the feed item's description.

import { loadMarkdownPosts } from "newsmlg2"

const ADOC_DESCRIPTION = /^:description:\s*(.+)$/m

/** The `:description:` attribute value from an AsciiDoc body, if present. */
export function adocDescription(body) {
  const match = body.match(ADOC_DESCRIPTION)
  return match ? match[1].trim() : undefined
}

/** Fill `description` from the AsciiDoc `:description:` attribute. */
export function withDescription(post) {
  if (post.description || post.format !== "adoc") return post
  const description = adocDescription(post.body)
  return description ? { ...post, description } : post
}

/** Dated posts newest-first, with the excerpt and canonical URL for the feed. */
export function loadSpokePosts({ contentDir, base, postsPath = "blog" }) {
  // Astro builds directory pages (`/blog/<date>-<slug>/`), and newsmlg2's
  // derived canonical has no trailing slash, so the host 301s it — set it
  // explicitly to the page's final URL.
  const root = base.replace(/\/$/, "")
  return loadMarkdownPosts({ contentDir }).map((post) => ({
    ...withDescription(post),
    canonical: `${root}/${postsPath}/${post.date}-${post.slug}/`,
  }))
}
