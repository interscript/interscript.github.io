// Emits the spoke repository via the newsmlg2 library API.
import { cpSync, existsSync, readFileSync } from "node:fs"
import * as asciidoctor from "@asciidoctor/core"
import { load as yamlLoad } from "js-yaml"
import { marked } from "marked"
import { emitNewsml, loadMarkdownPosts, validateOutput } from "newsmlg2"

const cfg = yamlLoad(readFileSync("spoke.yaml", "utf8"))
const posts = loadMarkdownPosts({ contentDir: cfg.contentDir })
const renderedAdoc = new Map(
  await Promise.all(
    posts
      .filter((p) => p.format === "adoc")
      .map(async (p) => [p, await asciidoctor.convert(p.body, { standalone: false })]),
  ),
)

const n = emitNewsml({
  spoke: { id: cfg.id, name: cfg.name, base: cfg.base },
  posts,
  outDir: cfg.outDir,
  renderBody: (body, post) =>
    post.format === "adoc" ? renderedAdoc.get(post) : marked.parse(body, { async: false }),
})

const errors = validateOutput(cfg.outDir)
if (errors.length) {
  for (const e of errors) console.error(`newsml: ${e}`)
  process.exit(1)
}
if (cfg.outDir === "dist/news-data" && existsSync("dist/client")) {
  cpSync(cfg.outDir, "dist/client/news-data", { recursive: true })
}
console.log(`newsml: ${n} item(s) -> ${cfg.outDir}`)
