/**
 * Astro content loader for AsciiDoc files.
 *
 * Reads .adoc files from a directory, parses frontmatter (title, author,
 * date, description) from the AsciiDoc header manually, and converts the body
 * to HTML via @asciidoctor/core. The Astro page renders the HTML directly.
 *
 * Pure function; no global state. Adding new content types doesn't
 * modify the renderer (OCP).
 */

import { readFileSync, readdirSync } from "node:fs"
import { basename, join, resolve } from "node:path"
import * as asciidoctor from "@asciidoctor/core"

export interface AsciiDocEntry {
  id: string
  data: {
    title: string
    author: string
    date: string
    description?: string
    summary?: string
  }
  body: string
  filePath: string
}

interface ParsedHeader {
  title: string
  author: string
  date: string
  description?: string
  body: string
}

function parseAsciiDocHeader(raw: string): ParsedHeader {
  const lines = raw.split("\n")
  let title = ""
  let author = ""
  let date = ""
  let description: string | undefined

  // First non-empty `= ` line is the title
  const titleLine = lines.find((l) => l.startsWith("= "))
  if (titleLine) {
    title = titleLine.replace(/^=\s+/, "").trim()
  }

  // Subsequent non-attribute lines, before the first attribute (`:`):
  // - Line 2 (if present) is author(s)
  // - `v1.0, YYYY-MM-DD` line gives date
  // Attribute entries in the header carry the optional `:description:` excerpt.
  const bodyStartIdx = lines.findIndex((l, i) => i > 0 && l.trim() === "")
  const headerLines = lines.slice(1, bodyStartIdx < 0 ? lines.length : bodyStartIdx)
  for (const l of headerLines) {
    const trimmed = l.trim()
    if (!trimmed) continue
    if (trimmed.startsWith(":")) {
      const descriptionMatch = trimmed.match(/^:description:\s*(.+)$/)
      if (descriptionMatch) description = descriptionMatch[1]!.trim()
      continue
    }
    const versionMatch = trimmed.match(/^v[\d.]+,\s*([\d-]+)/)
    if (versionMatch) {
      date = versionMatch[1]!
      continue
    }
    if (!author) author = trimmed
  }

  return { title, author, date, description, body: raw }
}

/**
 * Render one .adoc file (relative to project root). Used by pages that
 * compose a handful of specific sections (e.g. /usage) rather than a
 * whole docs directory.
 */
export function renderAsciiDocFile(path: string): AsciiDocEntry {
  const filePath = resolve(process.cwd(), path)
  const raw = readFileSync(filePath, "utf8")
  const header = parseAsciiDocHeader(raw)
  const body = asciidoctor.convert(raw, { standalone: false }) as unknown as string
  const id = basename(filePath, ".adoc")
  return {
    id,
    data: {
      title: header.title || id,
      author: header.author,
      date: header.date,
      description: header.description,
      summary: extractSummary(raw),
    },
    body,
    filePath,
  }
}

/**
 * Read every .adoc file in `dir` (relative to project root) and return
 * parsed entries sorted newest-first by date. Pure function; no global
 * state.
 */
export function renderAsciiDocDir(dir: string): AsciiDocEntry[] {
  const fullDir = resolve(process.cwd(), dir)
  const files = readdirSync(fullDir).filter((f) => f.endsWith(".adoc"))

  return files
    .map((file) => renderAsciiDocFile(join(dir, file)))
    .sort((a, b) => b.data.date.localeCompare(a.data.date))
}

function extractSummary(raw: string): string | undefined {
  const lines = raw.split("\n")
  const bodyStart = lines.findIndex((l, i) => i > 0 && l.trim() === "")
  if (bodyStart < 0) return undefined
  const para: string[] = []
  for (const l of lines.slice(bodyStart + 1)) {
    const t = l.trim()
    if (!t) {
      if (para.length > 0) break
      continue
    }
    // Skip headings, block attributes and attribute entries before the lead paragraph.
    if (t.startsWith("=") || t.startsWith(":") || t.startsWith("[")) continue
    para.push(t)
  }
  const summary = para
    .join(" ")
    .replace(/https?:\/\/\S+\[([^\]]+)\]/g, "$1")
    .replace(/\*+/g, "")
    .replace(/`/g, "")
  if (summary.length === 0) return undefined
  return summary.slice(0, 200) + (summary.length > 200 ? "…" : "")
}
