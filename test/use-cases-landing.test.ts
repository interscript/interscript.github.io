/**
 * Vitest for the use-case landing pages (/use-cases/[slug]) and the hub
 * links into them. Reads from dist/ after `npm run build`.
 */

import { describe, it, expect } from "vitest"
import { readFileSync, existsSync } from "node:fs"
import { resolve } from "node:path"
import { useCases } from "../src/data/use-cases"

const DIST = resolve(process.cwd(), "dist/client")
const catalogue = JSON.parse(
  readFileSync(resolve(process.cwd(), "src/data/maps-catalogue.json"), "utf8"),
) as Record<string, unknown>

function readHtml(path: string): string {
  const full = resolve(DIST, path)
  if (!existsSync(full)) {
    throw new Error(`Not built: ${path} — run 'npm run build' first`)
  }
  return readFileSync(full, "utf8")
}

function resolvesInternal(href: string): boolean {
  const clean = href.split(/[?#]/)[0]!
  if (!clean.startsWith("/")) return true
  const rel = clean.replace(/^\//, "").replace(/\/$/, "")
  if (rel === "") return existsSync(resolve(DIST, "index.html"))
  return (
    existsSync(resolve(DIST, rel, "index.html")) ||
    existsSync(resolve(DIST, `${rel}.html`)) ||
    existsSync(resolve(DIST, rel))
  )
}

describe("use-case landing data", () => {
  it("defines the seven use cases with stable slugs", () => {
    expect(useCases.map((u) => u.slug).sort()).toEqual([
      "academic",
      "genealogy",
      "geospatial",
      "libraries",
      "newsrooms",
      "passports",
      "vocalization",
    ])
  })

  it("references only real system codes in the map catalogue", () => {
    for (const uc of useCases) {
      expect(uc.systems.length, uc.slug).toBeGreaterThan(0)
      for (const s of uc.systems) {
        expect(catalogue, `${uc.slug} → ${s.code}`).toHaveProperty(s.code)
      }
    }
  })
})

describe("use-case landing pages", () => {
  it("builds a landing page for every slug", () => {
    for (const uc of useCases) {
      expect(existsSync(resolve(DIST, "use-cases", uc.slug, "index.html")), uc.slug).toBe(true)
    }
  })

  it("links every recommended system to its /maps/<code> page", () => {
    for (const uc of useCases) {
      const html = readHtml(`use-cases/${uc.slug}/index.html`)
      for (const s of uc.systems) {
        expect(html, `${uc.slug} → ${s.code}`).toContain(`href="/maps/${s.code}"`)
        expect(existsSync(resolve(DIST, "maps", s.code, "index.html")), s.code).toBe(true)
      }
    }
  })

  it("includes at least one tool link per landing", () => {
    for (const uc of useCases) {
      const html = readHtml(`use-cases/${uc.slug}/index.html`)
      expect(uc.tools.length, uc.slug).toBeGreaterThan(0)
      for (const t of uc.tools) {
        expect(html, `${uc.slug} → ${t.href}`).toContain(`href="${t.href}"`)
      }
    }
  })

  it("renders the byte-exact example and authority links on every landing", () => {
    for (const uc of useCases) {
      const html = readHtml(`use-cases/${uc.slug}/index.html`)
      expect(html, uc.slug).toContain(uc.exampleInput)
      expect(html, uc.slug).toContain(uc.exampleOutput)
      expect(uc.authorities.length, uc.slug).toBeGreaterThan(0)
      for (const a of uc.authorities) {
        expect(html, `${uc.slug} → ${a.href}`).toContain(`href="${a.href}"`)
      }
    }
  })

  it("has only internal links that resolve to built pages", () => {
    for (const uc of useCases) {
      const html = readHtml(`use-cases/${uc.slug}/index.html`)
      const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!)
      for (const href of hrefs) {
        if (!href.startsWith("/")) continue
        expect(resolvesInternal(href), `${uc.slug} → ${href}`).toBe(true)
      }
    }
  })

  it("links sibling use cases and the hub from each landing", () => {
    for (const uc of useCases) {
      const html = readHtml(`use-cases/${uc.slug}/index.html`)
      expect(html).toContain('href="/use-cases"')
      for (const sibling of useCases) {
        if (sibling.slug === uc.slug) continue
        expect(html, `${uc.slug} → ${sibling.slug}`).toContain(`href="/use-cases/${sibling.slug}"`)
      }
    }
  })
})

describe("use-cases hub", () => {
  const hub = readHtml("use-cases/index.html")

  it("links every use-case landing", () => {
    for (const uc of useCases) {
      expect(hub, uc.slug).toContain(`href="/use-cases/${uc.slug}"`)
    }
  })

  it("keeps the Try the API CTA", () => {
    expect(hub).toContain('href="/api"')
    expect(hub).toMatch(/Try the API/)
  })

  it("has only internal links that resolve to built pages", () => {
    const hrefs = [...hub.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!)
    for (const href of hrefs) {
      if (!href.startsWith("/")) continue
      expect(resolvesInternal(href), href).toBe(true)
    }
  })
})
