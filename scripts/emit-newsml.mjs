// Emits the spoke repository via the newsmlg2 library API.
import { cpSync, existsSync, readFileSync } from "node:fs"
import * as asciidoctor from "@asciidoctor/core"
import { load as yamlLoad } from "js-yaml"
import { marked } from "marked"
import { emitNewsml, validateOutput } from "newsmlg2"
import { loadSpokePosts } from "./lib/newsml-posts.mjs"

const cfg = yamlLoad(readFileSync("spoke.yaml", "utf8"))
const base = cfg.base.replace(/\/$/, "")
const postsPath = cfg.postsPath ?? "blog"
const posts = loadSpokePosts({ contentDir: cfg.contentDir, base, postsPath })
const renderedAdoc = new Map(
  await Promise.all(
    posts
      .filter((p) => p.format === "adoc")
      .map(async (p) => [p, await asciidoctor.convert(p.body, { standalone: false })]),
  ),
)

const n = emitNewsml({
  spoke: { id: cfg.id, name: cfg.name, base: cfg.base, guidPrefix: cfg.guidPrefix, postsPath },
  posts,
  outDir: cfg.outDir,
  renderBody: (body, post) =>
    post.format === "adoc" ? renderedAdoc.get(post) : marked.parse(body, { async: false }),
})

const errors = validateOutput(cfg.outDir, { guidPrefix: cfg.guidPrefix })
if (errors.length) {
  for (const e of errors) console.error(`newsml: ${e}`)
  process.exit(1)
}
if (cfg.outDir === "dist/news-data" && existsSync("dist/client")) {
  cpSync(cfg.outDir, "dist/client/news-data", { recursive: true })
}
console.log(`newsml: ${n} item(s) -> ${cfg.outDir}`)
