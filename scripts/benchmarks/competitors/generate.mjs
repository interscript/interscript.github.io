#!/usr/bin/env node
// Competitive benchmark: the Interscript native engine (Ruby) against
// general-purpose transliteration libraries on the same script's text —
// ICU's `uconv` transliterators, Python unidecode, AnyAscii.
//
// NEVER hand-edit src/data/benchmarks-competitors.json — regenerate it:
//
//   node scripts/benchmarks/competitors/generate.mjs
//
// (on a quiet machine — clean serial runs; or dispatch the
// `.github/workflows/bench-competitors.yml` workflow for a clean runner).
//
// For every script group (groups.mjs) the input is the golden capture's
// own text for that script pair (`src` rows concatenated, unique, repeated
// to ~1M characters). Measured per library and group:
//
//   throughput   chars/sec, in-process, median of 3 measured passes after a
//                warm-up pass; ICU's number is `uconv` wall clock for the
//                whole file (includes ~20 ms process startup)
//   coldStartMs  wall clock of a fresh process: start the interpreter/CLI,
//                load the library, transliterate the first sample — median of 3
//   samples      each library's output for the first golden rows of the
//                group's Interscript map (so the differences are visible)
//
// The comparison is script-level: Interscript maps are per-authority
// standards; ICU, unidecode and anyascii are generic per-script
// transliterators. See README.md.

import { spawnSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import {
  GOLDEN_JSONL,
  REPO_ROOT,
  RUBY_BIN,
  SIBLINGS,
  headSha,
  machineProfile,
  median,
} from "../config.mjs"
import { GROUPS } from "./groups.mjs"

const HERE = dirname(fileURLToPath(import.meta.url))
const RUNS = 3
const TARGET_CHARS = Number(process.env.BENCH_TARGET_CHARS ?? 300_000)
const SAMPLE_ROWS = 3
const OUT = resolve(REPO_ROOT, "src", "data", "benchmarks-competitors.json")
const PYTHON_BIN = process.env.PYTHON_BIN ?? "python3"
const UCONV_BIN = process.env.UCONV_BIN ?? "uconv"
const RUBY_LIB = process.env.INTERSCRIPT_RUBY_LIB ?? null
const MAX_BUFFER = 64 * 1024 * 1024

const log = (...a) => console.log("[bench:competitors]", ...a)

/** Unicode code points in a string (not UTF-16 units). */
const codePoints = (s) => [...s].length
const round1 = (n) => Math.round(n * 10) / 10

function goldenRows() {
  return readFileSync(GOLDEN_JSONL(), "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line))
}

function groupInput(rows, group) {
  const tag = `-${group.pair[0]}-${group.pair[1]}-`
  const all = rows.filter((r) => r.map.includes(tag))
  const unique = [...new Set(all.map((r) => r.src))]
  const base = unique.join("\n")
  const reps = Math.max(1, Math.ceil(TARGET_CHARS / codePoints(base)))
  const text = Array(reps).fill(base).join("\n")
  const sampleMap = group.sampleMap ?? group.map
  const sampleRows = rows
    .filter((r) => r.map === sampleMap && codePoints(r.src) >= 4)
    .slice(0, SAMPLE_ROWS)
  return { all, unique, text, sampleRows, sampleMap }
}

function medianMs(fn) {
  const times = []
  for (let i = 0; i < RUNS; i++) {
    const t0 = performance.now()
    fn()
    times.push(performance.now() - t0)
  }
  return median(times)
}

function runChecked(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: "utf8", maxBuffer: MAX_BUFFER, ...opts })
  if (r.error) throw new Error(`${cmd}: ${r.error.message}`)
  if (r.status !== 0) {
    throw new Error(`${cmd} ${args.join(" ")} exited ${r.status}:\n${r.stderr || ""}`)
  }
  return r.stdout
}

function main() {
  const goldenPath = GOLDEN_JSONL()
  if (!goldenPath)
    throw new Error("no golden capture: set INTERSCRIPT_RS to an interscript-rs checkout")
  const rows = goldenRows()
  const work = mkdtempSync(resolve(tmpdir(), "isc-bench-competitors-"))

  // --- inputs -------------------------------------------------------------
  let totalChars = 0
  const inputs = GROUPS.map((group) => {
    const { all, unique, text, sampleRows, sampleMap } = groupInput(rows, group)
    const textPath = resolve(work, `${group.id}.txt`)
    writeFileSync(textPath, text)
    const chars = codePoints(text)
    totalChars += chars
    return {
      group,
      textPath,
      text,
      chars,
      rows: all.length,
      uniqueRows: unique.length,
      sampleRows,
      sampleMap,
      samples: sampleRows.map((r) => r.src),
    }
  })

  const jobsPath = resolve(work, "jobs.json")
  writeFileSync(
    jobsPath,
    JSON.stringify(
      inputs.map((i) => ({
        id: i.group.id,
        map: i.group.map,
        sampleMap: i.sampleMap,
        text: i.textPath,
        samples: i.samples,
      })),
    ),
  )

  // --- throughput legs ----------------------------------------------------
  log("ruby (Interscript native engine) …")
  const rubyOut = runChecked(RUBY_BIN, [
    ...(RUBY_LIB ? ["-I", RUBY_LIB] : []),
    resolve(HERE, "legs.rb"),
    jobsPath,
  ])
  const ruby = JSON.parse(rubyOut)

  log("python (unidecode, anyascii) …")
  const pyOut = runChecked(PYTHON_BIN, [resolve(HERE, "legs.py"), jobsPath])
  const py = JSON.parse(pyOut)

  log("icu (uconv) …")
  const icuVersionLine = runChecked(UCONV_BIN, ["--version"]).trim()
  const icuVersion = icuVersionLine.match(/ICU \S+/)?.[0] ?? icuVersionLine
  const icu = {}
  const icuSamples = {}
  for (const input of inputs) {
    const transform = input.group.icu
    const args = ["-f", "utf-8", "-t", "utf-8", "-x", transform]
    runChecked(UCONV_BIN, args, { input: input.text }) // warm-up / reachability
    const ms = medianMs(() => runChecked(UCONV_BIN, args, { input: input.text }))
    icu[input.group.id] = {
      charsPerSec: Math.round(input.chars / (ms / 1000)),
      medianMs: round1(ms),
    }
    // one process per sample: golden rows can contain newlines, so a
    // joined run cannot be split back
    icuSamples[input.group.id] = input.samples.map((s) => runChecked(UCONV_BIN, args, { input: s }))
  }

  // --- cold start: fresh process to first result ---------------------------
  log("cold starts …")
  const coldStartMs = { interscript: {}, icu: {}, unidecode: {}, anyascii: {} }
  for (const input of inputs) {
    const g = input.group
    const sample = input.samples[0]
    coldStartMs.interscript[g.id] = round1(
      medianMs(() =>
        runChecked(RUBY_BIN, [
          ...(RUBY_LIB ? ["-I", RUBY_LIB] : []),
          "-e",
          "require 'interscript'; print Interscript.transliterate(ARGV[0], ARGV[1])",
          g.map,
          sample,
        ]),
      ),
    )
    coldStartMs.unidecode[g.id] = round1(
      medianMs(() =>
        runChecked(PYTHON_BIN, [
          "-c",
          "import sys, unidecode; sys.stdout.write(unidecode.unidecode(sys.argv[1]))",
          sample,
        ]),
      ),
    )
    coldStartMs.anyascii[g.id] = round1(
      medianMs(() =>
        runChecked(PYTHON_BIN, [
          "-c",
          "import sys, anyascii; sys.stdout.write(anyascii.anyascii(sys.argv[1]))",
          sample,
        ]),
      ),
    )
    coldStartMs.icu[g.id] = round1(
      medianMs(() =>
        runChecked(UCONV_BIN, ["-f", "utf-8", "-t", "utf-8", "-x", g.icu], { input: sample }),
      ),
    )
  }

  // --- coverage -------------------------------------------------------------
  const catalogue = JSON.parse(
    readFileSync(resolve(REPO_ROOT, "src/data/maps-catalogue.json"), "utf8"),
  )
  const systems = Object.keys(catalogue).length
  const authorities = new Set(
    Object.values(catalogue)
      .map((e) => e.data?.authority_id)
      .filter(Boolean),
  ).size
  const icuList = runChecked(UCONV_BIN, ["-L"]).split(/\s+/).filter(Boolean)
  const coverage = {
    interscript: {
      systems,
      authorities,
      note: "authority-standard maps (ISO, BGN/PCGN, ALA-LC, UN, ODNI, …) — one map per standard and language",
    },
    icu: {
      transliterators: icuList.length,
      bgnVariants: icuList.filter((t) => t.includes("/BGN")).length,
      unegnVariants: icuList.filter((t) => t.includes("/UNGEGN")).length,
      note: "script-level transliterators (plus a few authority variants)",
    },
    unidecode: {
      note: "one ASCII-folding table per script/block — no authority standards",
    },
    anyascii: {
      note: "one ASCII-folding table per script — no authority standards",
    },
  }

  // --- assemble -------------------------------------------------------------
  const data = {
    schema: 1,
    generatedAt: new Date().toISOString(),
    methodology: {
      runs: RUNS,
      aggregation: "median",
      serial: true,
      targetChars: TARGET_CHARS,
      throughput:
        "chars/sec on the same script's text: in-process for ruby/python (3 measured passes after a warm-up); ICU is the uconv wall clock for the whole file (includes ~20 ms process startup)",
      coldStartMs:
        "wall clock of a fresh process: start the interpreter/CLI, load the library, transliterate the first sample (median of 3)",
      comparison:
        "script-level only: Interscript maps are per-authority standards (ISO, BGN/PCGN, ALA-LC, UN, ODNI, …); ICU, unidecode and anyascii are generic per-script transliterators. Throughput says nothing about output equality — see the samples",
    },
    machine: machineProfile(),
    golden: {
      repo: "interscript/interscript-rs",
      path: "tests/golden/isc-wf0.jsonl",
      rows: rows.length,
      sha: headSha(SIBLINGS.rs),
    },
    libraries: {
      interscript: {
        name: "Interscript",
        runtime: `Ruby ${ruby.ruby} native engine`,
        version: ruby.version,
        note: "Interscript.transliterate(map, text) — the gem's default engine",
      },
      icu: {
        name: "ICU",
        runtime: "uconv",
        version: icuVersion,
        note: "uconv -x <transliterator>",
      },
      unidecode: {
        name: "Unidecode",
        runtime: `Python ${py.python}`,
        version: py.versions.unidecode,
        note: "unidecode.unidecode(text)",
      },
      anyascii: {
        name: "AnyAscii",
        runtime: `Python ${py.python}`,
        version: py.versions.anyascii,
        note: "anyascii.anyascii(text)",
      },
    },
    coverage,
    groups: inputs.map((input) => {
      const g = input.group
      const r = ruby.groups[g.id]
      const u = py.libraries.unidecode.groups[g.id]
      const a = py.libraries.anyascii.groups[g.id]
      const c = icu[g.id]
      return {
        id: g.id,
        label: g.label,
        pair: `${g.pair[0]} → ${g.pair[1]}`,
        rows: input.rows,
        uniqueRows: input.uniqueRows,
        chars: input.chars,
        interscriptMap: g.map,
        interscriptSampleMap: input.sampleMap,
        interscriptNative: r.native,
        icuTransform: g.icu,
        throughput: {
          interscript: { charsPerSec: r.charsPerSec, medianMs: r.medianMs },
          icu: { charsPerSec: c.charsPerSec, medianMs: c.medianMs },
          unidecode: { charsPerSec: u.charsPerSec, medianMs: u.medianMs },
          anyascii: { charsPerSec: a.charsPerSec, medianMs: a.medianMs },
        },
        coldStartMs: {
          interscript: coldStartMs.interscript[g.id],
          icu: coldStartMs.icu[g.id],
          unidecode: coldStartMs.unidecode[g.id],
          anyascii: coldStartMs.anyascii[g.id],
        },
        samples: input.samples.map((src, i) => ({
          src,
          interscript: r.samples[i],
          icu: icuSamples[g.id][i],
          unidecode: u.samples[i],
          anyascii: a.samples[i],
        })),
      }
    }),
  }

  writeFileSync(OUT, JSON.stringify(data, null, 2) + "\n")
  rmSync(work, { recursive: true, force: true })
  log(`wrote ${OUT}`)
  log(`groups: ${GROUPS.map((g) => g.id).join(", ")} — ${totalChars} chars total`)
  for (const g of data.groups) {
    log(
      `${g.id.padEnd(5)} ${String(g.throughput.interscript.charsPerSec).padStart(8)} isc | ` +
        `${String(g.throughput.icu.charsPerSec).padStart(8)} icu | ` +
        `${String(g.throughput.unidecode.charsPerSec).padStart(8)} unidecode | ` +
        `${String(g.throughput.anyascii.charsPerSec).padStart(8)} anyascii  (chars/s)`,
    )
  }
}

try {
  main()
} catch (e) {
  console.error("[bench:competitors] FAILED:", e.message)
  process.exit(1)
}
