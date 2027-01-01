import { describe, it, expect, beforeAll } from "vitest"
import { execFileSync } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { load as yamlLoad } from "js-yaml"
import * as asciidoctor from "@asciidoctor/core"
import { marked } from "marked"
import { emitNewsml, parseNewsItem, parseNewsMessage, validateOutput } from "newsmlg2"
import { loadSpokePosts } from "../scripts/lib/newsml-posts.mjs"

const ROOT = process.cwd()
const OUT_DIR = resolve(ROOT, "dist/news-data")
const CLIENT_DIR = resolve(ROOT, "dist/client")

describe("NewsML-G2 spoke feed", () => {
  beforeAll(() => {
    execFileSync("npm", ["run", "build"], { cwd: ROOT, stdio: "pipe" })
  }, 120_000)

  it("passes validateOutput with zero errors", () => {
    expect(validateOutput(OUT_DIR)).toEqual([])
  })

  it("emits one article package and one <newsItem> per dated post with matching built pages", () => {
    const cfg = yamlLoad(readFileSync(resolve(ROOT, "spoke.yaml"), "utf8")) as {
      contentDir: string
      base: string
    }
    const posts = loadSpokePosts({
      contentDir: resolve(ROOT, cfg.contentDir),
      base: cfg.base,
      postsPath: "blog",
    })
    expect(posts.length).toBeGreaterThan(0)

    const xml = readFileSync(join(OUT_DIR, "newsml.xml"), "utf8")
    const newsItemMatches = xml.match(/<newsItem\b/g) ?? []
    expect(newsItemMatches).toHaveLength(posts.length)

    const msg = parseNewsMessage(xml)
    expect(msg.items).toHaveLength(posts.length)

    const articleDirs = readdirSync(join(OUT_DIR, "articles"), { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
    expect(articleDirs).toHaveLength(posts.length)

    for (const post of posts) {
      const slugWithDate = `${post.date}-${post.slug}`
      expect(articleDirs).toContain(slugWithDate)

      const expectedCanonical = `https://interscript.org/blog/${slugWithDate}/`
      const indexItem = msg.items.find((i) => i.itemMeta?.canonical === expectedCanonical)
      expect(indexItem).toBeDefined()
      expect(post.description).toBeTruthy()
      expect(indexItem?.contentMeta?.description).toBe(post.description)

      const articleXml = readFileSync(join(OUT_DIR, "articles", slugWithDate, "newsml.xml"), "utf8")
      const fullItem = parseNewsItem(articleXml)
      expect(fullItem.itemMeta?.canonical).toBe(expectedCanonical)
      expect(fullItem.contentMeta?.description).toBe(post.description)

      expect(existsSync(join(CLIENT_DIR, "blog", slugWithDate, "index.html"))).toBe(true)
      expect(
        existsSync(join(CLIENT_DIR, "news-data", "articles", slugWithDate, "newsml.xml")),
      ).toBe(true)
    }
  })

  it("produces byte-identical output on re-emission", async () => {
    const cfg = yamlLoad(readFileSync(resolve(ROOT, "spoke.yaml"), "utf8")) as {
      id: string
      name: string
      base: string
      guidPrefix?: string
      contentDir: string
    }
    const posts = loadSpokePosts({
      contentDir: resolve(ROOT, cfg.contentDir),
      base: cfg.base,
      postsPath: "blog",
    })
    const renderedAdoc = new Map(
      await Promise.all(
        posts
          .filter((p) => p.format === "adoc")
          .map(async (p) => [p, await asciidoctor.convert(p.body, { standalone: false })]),
      ),
    )

    const tmp = mkdtempSync(join(tmpdir(), "interscript-newsml-"))
    try {
      emitNewsml({
        spoke: {
          id: cfg.id,
          name: cfg.name,
          base: cfg.base,
          guidPrefix: cfg.guidPrefix,
          postsPath: "blog",
        },
        posts,
        outDir: tmp,
        renderBody: (body, post) =>
          post.format === "adoc"
            ? (renderedAdoc.get(post) as string)
            : marked.parse(body, { async: false }),
      })

      expect(readFileSync(join(tmp, "newsml.xml"), "utf8")).toBe(
        readFileSync(join(OUT_DIR, "newsml.xml"), "utf8"),
      )

      for (const post of posts) {
        const slugWithDate = `${post.date}-${post.slug}`
        expect(readFileSync(join(tmp, "articles", slugWithDate, "newsml.xml"), "utf8")).toBe(
          readFileSync(join(OUT_DIR, "articles", slugWithDate, "newsml.xml"), "utf8"),
        )
        expect(readFileSync(join(tmp, "articles", slugWithDate, "body.md"), "utf8")).toBe(
          readFileSync(join(OUT_DIR, "articles", slugWithDate, "body.md"), "utf8"),
        )
      }
    } finally {
      rmSync(tmp, { recursive: true, force: true })
    }
  })
})
