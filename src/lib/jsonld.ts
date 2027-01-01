/**
 * schema.org JSON-LD for the site's article pages.
 *
 * Base.astro renders these documents as `application/ld+json` scripts in the
 * page head. The builders are pure: the page supplies the post metadata and
 * its canonical URL, so the structured data always matches the rendered page.
 */

export type JsonLdDocument = Record<string, unknown>

export interface BlogPostingInput {
  /** Post title (the AsciiDoc doctitle), used as `headline`. */
  title: string
  /** The post excerpt (`:description:` in the AsciiDoc header). */
  description?: string
  /** Author name from the AsciiDoc header. */
  author?: string
  /** Publication date from the post header (`YYYY-MM-DD`). */
  date: string
  /** Canonical URL of the article page. */
  url: string
  /** Absolute URL of the site root (publisher URL). */
  siteUrl: string
  /** Absolute URL of the site social card, used as the article image. */
  imageUrl: string
}

export interface BreadcrumbEntry {
  name: string
  url: string
}

/** Author profiles linked from structured data (schema.org `author.url`). */
const AUTHOR_PROFILES: Record<string, string> = {
  "Ronald Tse": "https://github.com/ronaldtse",
}

/** Site identity used for the publisher. */
const PUBLISHER_NAME = "Interscript"
const PUBLISHER_LOGO = "/android-chrome-512x512.png"

/** The site social card is 1200×630 (Base.astro's og:image dimensions). */
const SOCIAL_IMAGE_WIDTH = 1200
const SOCIAL_IMAGE_HEIGHT = 630

/**
 * The post header carries a date, not a clock time. The NewsML-G2 emitter
 * stamps the same UTC midnight (`2026-12-21T00:00:00+00:00`), so the visible
 * date and the structured date agree.
 */
export function publicationTimestamp(date: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T00:00:00+00:00` : date
}

function authorNode(name: string): JsonLdDocument {
  const url = AUTHOR_PROFILES[name]
  return {
    "@type": "Person",
    name,
    ...(url ? { url } : {}),
  }
}

/**
 * Article structured data for a blog post: `BlogPosting` with the fields the
 * SOTA publication criteria ask for — timezone-qualified `datePublished`,
 * `author` with a profile URL, `publisher`, `image` and `mainEntityOfPage`.
 */
export function blogPostingJsonLd(input: BlogPostingInput): JsonLdDocument {
  const { title, description, author, date, url, siteUrl, imageUrl } = input
  const timestamp = publicationTimestamp(date)
  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: title,
    ...(description ? { description } : {}),
    datePublished: timestamp,
    dateModified: timestamp,
    ...(author ? { author: authorNode(author) } : {}),
    publisher: {
      "@type": "Organization",
      name: PUBLISHER_NAME,
      url: siteUrl,
      logo: {
        "@type": "ImageObject",
        url: new URL(PUBLISHER_LOGO, siteUrl).href,
        width: 512,
        height: 512,
      },
    },
    image: {
      "@type": "ImageObject",
      url: imageUrl,
      width: SOCIAL_IMAGE_WIDTH,
      height: SOCIAL_IMAGE_HEIGHT,
    },
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": url,
    },
    url,
    inLanguage: "en",
  }
}

/** Breadcrumb trail for an article page (Home → Blog → post). */
export function breadcrumbListJsonLd(entries: BreadcrumbEntry[]): JsonLdDocument {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: entries.map((entry, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: entry.name,
      item: entry.url,
    })),
  }
}

/**
 * Serialize a JSON-LD document for embedding in a `<script>` tag. `<` is
 * escaped so post titles can never close the script element.
 */
export function serializeJsonLd(document: JsonLdDocument): string {
  return JSON.stringify(document).replace(/</g, "\\u003c")
}
