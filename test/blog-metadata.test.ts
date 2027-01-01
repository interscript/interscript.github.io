/**
 * Blog article metadata: the AsciiDoc `:description:` excerpt and the
 * schema.org JSON-LD rendered on the article pages.
 */

import { describe, it, expect } from "vitest"
import {
  blogPostingJsonLd,
  breadcrumbListJsonLd,
  publicationTimestamp,
  serializeJsonLd,
} from "../src/lib/jsonld"
import { renderAsciiDocDir } from "../src/content/loaders/asciidoc"

const BASE = {
  title: "One engine, four runtimes: the native engine era",
  description:
    "Ruby, Python, TypeScript and Rust now execute one transliteration engine, so the same input returns the same bytes in all four.",
  author: "Ronald Tse",
  date: "2026-12-21",
  url: "https://www.interscript.org/blog/2026-12-21-one-engine-four-runtimes/",
  siteUrl: "https://www.interscript.org/",
  imageUrl: "https://www.interscript.org/og-card.png",
}

describe("blogPostingJsonLd", () => {
  const doc = blogPostingJsonLd(BASE)

  it("emits BlogPosting with the article headline and description", () => {
    expect(doc["@context"]).toBe("https://schema.org")
    expect(doc["@type"]).toBe("BlogPosting")
    expect(doc.headline).toBe(BASE.title)
    expect(doc.description).toBe(BASE.description)
  })

  it("qualifies datePublished and dateModified with a time and timezone", () => {
    expect(doc.datePublished).toBe("2026-12-21T00:00:00+00:00")
    expect(doc.dateModified).toBe("2026-12-21T00:00:00+00:00")
  })

  it("links the author to their profile", () => {
    expect(doc.author).toEqual({
      "@type": "Person",
      name: "Ronald Tse",
      url: "https://github.com/ronaldtse",
    })
  })

  it("names the publisher with its logo and the site URL", () => {
    expect(doc.publisher).toEqual({
      "@type": "Organization",
      name: "Interscript",
      url: BASE.siteUrl,
      logo: {
        "@type": "ImageObject",
        url: "https://www.interscript.org/android-chrome-512x512.png",
        width: 512,
        height: 512,
      },
    })
  })

  it("gives the social card as the image and the canonical page as mainEntityOfPage", () => {
    expect(doc.image).toEqual({
      "@type": "ImageObject",
      url: BASE.imageUrl,
      width: 1200,
      height: 630,
    })
    expect(doc.mainEntityOfPage).toEqual({ "@type": "WebPage", "@id": BASE.url })
    expect(doc.url).toBe(BASE.url)
  })

  it("omits the description and author when the post has none", () => {
    const bare = blogPostingJsonLd({ ...BASE, description: undefined, author: undefined })
    expect(bare).not.toHaveProperty("description")
    expect(bare).not.toHaveProperty("author")
  })
})

describe("publicationTimestamp", () => {
  it("stamps a date-only post as UTC midnight", () => {
    expect(publicationTimestamp("2026-12-21")).toBe("2026-12-21T00:00:00+00:00")
  })

  it("leaves a value that is not a date alone", () => {
    expect(publicationTimestamp("2026-12")).toBe("2026-12")
  })
})

describe("breadcrumbListJsonLd", () => {
  it("numbers the trail Home → Blog → post", () => {
    const doc = breadcrumbListJsonLd([
      { name: "Home", url: "https://www.interscript.org/" },
      { name: "Blog", url: "https://www.interscript.org/blog/" },
      { name: BASE.title, url: BASE.url },
    ])
    expect(doc["@context"]).toBe("https://schema.org")
    expect(doc["@type"]).toBe("BreadcrumbList")
    expect(doc.itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "Home", item: "https://www.interscript.org/" },
      {
        "@type": "ListItem",
        position: 2,
        name: "Blog",
        item: "https://www.interscript.org/blog/",
      },
      { "@type": "ListItem", position: 3, name: BASE.title, item: BASE.url },
    ])
  })
})

describe("serializeJsonLd", () => {
  it("escapes < so a title cannot close the script element", () => {
    const out = serializeJsonLd({ headline: "A </script><script> title" })
    expect(out).not.toContain("</script>")
    expect(out).toContain("\\u003c/script>")
    expect(JSON.parse(out)).toEqual({ headline: "A </script><script> title" })
  })
})

describe("blog post excerpts", () => {
  const posts = renderAsciiDocDir("src/content/blog")

  it("every post carries a :description: excerpt of at most 25 words", () => {
    expect(posts.length).toBeGreaterThan(0)
    for (const post of posts) {
      expect(post.data.description, post.id).toBeTruthy()
      expect(post.data.description!.split(/\s+/).length, post.id).toBeLessThanOrEqual(25)
    }
  })

  it("reads the description from the AsciiDoc header, not the body summary", () => {
    const post = posts.find((p) => p.id === "2026-12-21-one-engine-four-runtimes")!
    expect(post.data.description).toBe(BASE.description)
    expect(post.data.summary).toBeTruthy()
    expect(post.data.summary).not.toContain(":description:")
  })
})
