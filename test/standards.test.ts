/**
 * /standards/ics-630-01 — the ICS 630-01 reference collection page.
 *
 * The page is rendered from AsciiDoc (src/content/standards/ics-630-01.adoc);
 * these assertions pin the route, the title, the annex table row count, and
 * the download link count.
 */
import { describe, it, expect } from "vitest"
import { readFileSync, existsSync } from "node:fs"
import { resolve } from "node:path"

const DIST = resolve(process.cwd(), "dist/client")

function readHtml(path: string): string {
  const full = resolve(DIST, path)
  if (!existsSync(full)) {
    throw new Error(`Not built: ${path} — run 'npm run build' first`)
  }
  return readFileSync(full, "utf8")
}

function tableRows(html: string, id: string): number {
  const table = html.match(new RegExp(`<table[^>]*\\bid="${id}"[^>]*>([\\s\\S]*?)</table>`))
  if (!table) return -1
  const rows = table[1]!.match(/<tr>/g) ?? []
  return rows.length - 1 // minus the header row
}

describe("ICS 630-01 standards page", () => {
  const html = readHtml("standards/ics-630-01/index.html")

  it("is served at /standards/ics-630-01", () => {
    expect(existsSync(resolve(DIST, "standards/ics-630-01/index.html"))).toBe(true)
  })

  it("carries the title", () => {
    expect(html).toMatch(/<title>ICS 630-01 — Foreign Language Transliteration Standards[^<]*<\/title>/)
    expect(html).toContain("ICS 630-01 — Foreign Language Transliteration Standards")
  })

  it("lists the 23 annexes in the annex coverage table", () => {
    expect(tableRows(html, "annex-coverage")).toBe(23)
  })

  it("lists all 29 documents with one download link each", () => {
    expect(tableRows(html, "documents-table")).toBe(29)
    const links = html.match(
      /https:\/\/github\.com\/interscript\/interscript-references\/releases\/download\/ics-630-01\//g,
    )
    expect(links).toHaveLength(29)
  })

  it("states the watermark and the checksum contract", () => {
    expect(html).toContain("Distributed by the Interscript reference collection")
    expect(html).toContain("SHA-256")
  })

  it("is linked from /authorities, /maps and /docs", () => {
    for (const path of ["authorities/index.html", "maps/index.html", "docs/index.html"]) {
      expect(readHtml(path)).toContain('href="/standards/ics-630-01"')
    }
  })
})
