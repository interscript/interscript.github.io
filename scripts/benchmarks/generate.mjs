#!/usr/bin/env node
// Orchestrates every benchmark leg SERIALLY (one runtime at a time —
// the parity-README methodology: clean serial runs, nothing else
// executing), aggregates medians, and writes src/data/benchmarks.json.
//
// NEVER hand-edit src/data/benchmarks.json — regenerate it:
//
//   npm run generate:benchmarks
//   (node scripts/benchmarks/generate.mjs)
//
// Legs (all median-of-3 unless noted):
//   corpus parse    ruby / ts / py in-process; rs via the iscrs binary
//                   (wall clock, includes ~20 ms process startup)
//   golden replay   the interscript-rs golden capture (isc-wf0.jsonl)
//                   through ruby / ts / py in-process; rs via iscrs
//                   capture (native single-process capture, includes
//                   corpus parse)
//   fixture         the committed fixed input set
//                   (fixtures/input-set.jsonl) through ruby / ts / py;
//                   rs throughput derived from its capture leg (rs has
//                   no batch transliteration CLI)
//
// Every leg also carries memory instrumentation (schema 2): peak RSS
// via an external /usr/bin/time wrap for ALL runtimes, plus cold/steady
// RSS from the driver scripts' in-process samplers (ruby/ts/py) or ps
// polling of the child (rs). See README "Memory instrumentation".

import { spawn, spawnSync } from "node:child_process"
import {
  existsSync,
  mkdirSync,
  readFileSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import os from "node:os"
import { resolve } from "node:path"
import {
  FIXTURE,
  GOLDEN_JSONL,
  LIBS_DIR,
  MAPS_DIR,
  PY_SRC,
  REPO_ROOT,
  RUBY_BIN,
  RUBY_LIB,
  RS_BINARY,
  SIBLINGS,
  TS_DIST,
  headSha,
  machineProfile,
  median,
  requireSiblings,
  runtimeVersions,
} from "./config.mjs"

const RUNS = 3
const OUT = resolve(REPO_ROOT, "src", "data", "benchmarks.json")

const log = (...a) => console.log("[bench]", ...a)

// ---------------------------------------------------------------------------
// Memory instrumentation (see README "Memory instrumentation")
//
// Peak RSS — the exact, cross-runtime-comparable measure — comes from
// executing every leg's process under /usr/bin/time (`-l` on macOS,
// `-v` on GNU/Linux) and parsing "maximum resident set size" (bytes on
// macOS, kbytes on GNU/Linux). Cold/steady RSS come from the in-process
// samplers in the driver scripts (stderr "rss <phase> <kb>" lines) for
// ruby/ts/py, and from ps sampling of the child process for the rs CLI
// legs (a compiled binary has no in-process sampler). All published
// memory values are MB (2^20 bytes), one decimal, matching the rs
// benchmark protocol (docs/benchmarks/PROTOCOL.md §Peak RSS d).
// ---------------------------------------------------------------------------

const TIME_BIN = "/usr/bin/time"
const TIME_FLAG = process.platform === "darwin" ? "-l" : "-v"
const TIME_AVAILABLE = existsSync(TIME_BIN)
const RSS_POLL_MS = 500

function timeWrap(cmd, args) {
  if (!TIME_AVAILABLE) return { cmd, args }
  return { cmd: TIME_BIN, args: [TIME_FLAG, cmd, ...args] }
}

/** Maximum resident set size from /usr/bin/time output, in KB. */
function parsePeakRssKb(stderr) {
  if (!TIME_AVAILABLE) return null
  const m = stderr.match(
    process.platform === "darwin"
      ? /^\s*(\d+)\s+maximum resident set size$/m
      : /Maximum resident set size \(kbytes\):\s*(\d+)/,
  )
  if (!m) return null
  const kb = Number(m[1])
  return process.platform === "darwin" ? kb / 1024 : kb
}

/** The driver samplers' stderr lines: `rss cold|firstpass|steady <kb>`. */
function parseRssSamples(stderr) {
  const samples = {}
  for (const m of stderr.matchAll(/^rss (cold|firstpass|steady) (\d+)$/gm)) {
    samples[m[1]] = Number(m[2])
  }
  return samples
}

const mb = (kb) => (kb === null || kb === undefined ? null : Math.round((kb / 1024) * 10) / 10)

const MEMORY_MECHANISMS = {
  peak: `whole-process maximum resident set size via ${TIME_BIN} ${TIME_FLAG}${
    process.platform === "darwin" ? " (macOS reports bytes)" : " (GNU time reports kbytes)"
  }`,
  driver: "in-process ps -o rss= samples (KB) emitted by the driver outside the timed sections",
  ts: "in-process process.memoryUsage().rss (node-native) emitted by the driver outside the timed sections",
  rs: "ps -o rss= sampling of the iscrs child process from the orchestrator (approximate; a compiled binary has no in-process sampler)",
}

function memoryBlock({ peakKb, coldKb, steadyKb, firstPassKb, perMapTotal, sampler }) {
  const entry = {
    peakRssMb: mb(peakKb),
    rssColdMb: mb(coldKb),
    rssSteadyMb: mb(steadyKb),
    ...(perMapTotal && coldKb && firstPassKb
      ? {
          rssPerMapFirstTouchMb:
            Math.round(((firstPassKb - coldKb) / 1024 / perMapTotal) * 1000) / 1000,
        }
      : {}),
    mechanism: `peak: ${MEMORY_MECHANISMS.peak}; cold/steady: ${sampler}`,
  }
  return entry
}

function runAndCapture(cmd, args) {
  const t0 = Date.now()
  const res = spawnSync(cmd, args, { encoding: "utf8" })
  const wallMs = Date.now() - t0
  if (res.error) throw res.error
  return { stdout: res.stdout ?? "", stderr: res.stderr ?? "", wallMs, status: res.status }
}

/** Spawn + poll the child's RSS via ps; for the rs CLI legs. */
function runAndCapturePolled(cmd, args, { intervalMs = RSS_POLL_MS, wrapped = false } = {}) {
  return new Promise((resolvePromise) => {
    const t0 = Date.now()
    const child = spawn(cmd, args)
    const rssKbSamples = []
    let stdout = ""
    let stderr = ""
    child.stdout.on("data", (d) => (stdout += d))
    child.stderr.on("data", (d) => (stderr += d))
    const timer = setInterval(() => {
      // Under the /usr/bin/time wrap the spawn pid is the wrapper and the
      // measured process is its fork — resolve it via pgrep -P and skip the
      // tick when it is not up (before the fork) or already reaped (the
      // wrapper's own ~1 MB RSS must never land in the samples). Without
      // the wrap the spawn pid IS the measured process.
      let pid = child.pid
      if (wrapped) {
        try {
          const out = spawnSync("pgrep", ["-P", String(child.pid)], { encoding: "utf8" })
          const found = Number(out.stdout?.split("\n")[0]?.trim())
          if (Number.isFinite(found) && found > 0) pid = found
          else return
        } catch {
          return
        }
      }
      try {
        const out = spawnSync("ps", ["-o", "rss=", "-p", String(pid)], { encoding: "utf8" })
        const kb = Number(out.stdout?.trim())
        if (Number.isFinite(kb) && kb > 0) rssKbSamples.push(kb)
      } catch {
        // process exited between the pgrep and the ps — skip the tick
      }
    }, intervalMs)
    child.on("close", (status, signal) => {
      clearInterval(timer)
      resolvePromise({
        stdout,
        stderr,
        wallMs: Date.now() - t0,
        status: status === null ? (signal ? 1 : null) : status,
        rssKbSamples,
      })
    })
  })
}

/** Parse "… <ok>/<total> … in <ms> ms …" driver lines. */
function parseDriverLine(line) {
  const m = line.match(/(\w+) (\w+) (\d+)\/(\d+) (?:maps|rows) in ([\d.]+) ms/)
  if (!m) return null
  return { runtime: m[1], kind: m[2], ok: Number(m[3]), total: Number(m[4]), ms: Number(m[5]) }
}

function runDriverLegs(name, cmd, args, expected = RUNS) {
  log(`${name}: start`)
  const wrapped = timeWrap(cmd, args)
  const { stdout, stderr, wallMs } = runAndCapture(wrapped.cmd, wrapped.args)
  const lines = stdout.split("\n").filter((l) => l.includes(" in "))
  if (lines.length !== expected) {
    console.error(stderr)
    throw new Error(`${name}: expected ${expected} result lines, got ${lines.length}`)
  }
  const parsed = lines.map(parseDriverLine)
  if (parsed.some((p) => !p || p.total === 0)) {
    console.error(stderr)
    throw new Error(`${name}: unparseable driver output: ${lines.join(" | ")}`)
  }
  const mss = parsed.map((p) => p.ms)
  const med = median(mss)
  // Every row/map must EXECUTE (an execution error is a harness or
  // engine failure — refuse to publish). Output divergence on replay
  // legs is a runtime finding, not a harness failure: record it and
  // surface it on the page. Parse legs must be corpus-complete.
  const failed = Math.min(...parsed.map((p) => p.ok))
  const errMatch = stderr.match(/exec_errors (\d+)/)
  const execErrors = errMatch ? Number(errMatch[1]) : 0
  const divMatch = stderr.match(/divergent (\d+)/)
  const divergent = divMatch ? Number(divMatch[1]) : 0
  // Maps the shipped engine cannot build by construction (the wasm facade's
  // ML funcall maps go through the host's transliterateAsync instead): the
  // driver names each on stderr and skips its rows; record it, never hide it.
  const unsupported = [...new Set([...stderr.matchAll(/^UNSUPPORTED ([\w.-]+):/gm)].map((m) => m[1]))]
  const urMatch = stderr.match(/unsupported_rows (\d+)/)
  const unsupportedRows = urMatch ? Number(urMatch[1]) : 0
  const kind = parsed[0].kind
  // A parse leg accounts in maps (an unsupported map is one unit); a replay
  // leg accounts in rows (the unsupported maps' rows are the skipped units).
  const accounted = failed + execErrors + divergent + (kind === "parse" ? unsupported.length : unsupportedRows)
  if (accounted !== parsed[0].total) {
    console.error(stderr)
    throw new Error(
      `${name}: row accounting mismatch (${failed} matched + ${execErrors} exec errors + ${divergent} divergent + ${unsupportedRows} unsupported rows + ${unsupported.length} unsupported maps != ${parsed[0].total})`,
    )
  }
  if (execErrors > 0) {
    console.error(stderr)
    throw new Error(`${name}: ${execErrors} row execution error(s) — refusing to publish`)
  }
  if (parsed[0].kind === "parse" && failed + unsupported.length !== parsed[0].total) {
    console.error(stderr)
    throw new Error(
      `${name}: only ${failed}/${parsed[0].total} maps parsed (${unsupported.length} unsupported) — fix the leg before publishing numbers`,
    )
  }
  const rss = parseRssSamples(stderr)
  const memory = memoryBlock({
    peakKb: parsePeakRssKb(stderr),
    coldKb: rss.cold,
    steadyKb: rss.steady,
    firstPassKb: rss.firstpass,
    perMapTotal: kind === "parse" ? parsed[0].total : null,
    sampler: cmd === process.execPath ? MEMORY_MECHANISMS.ts : MEMORY_MECHANISMS.driver,
  })
  log(
    `${name}: median ${med.toFixed(0)} ms (${parsed.map((p) => `${p.ok}/${p.total}`).join(", ")})${
      divergent > 0 ? ` [${divergent} divergent rows]` : ""
    }${unsupported.length ? ` [${unsupported.length} unsupported: ${unsupported.join(", ")}]` : ""}${
      unsupportedRows ? ` [${unsupportedRows} unsupported rows]` : ""
    } [${wallMs} ms total] rss peak ${memory.peakRssMb} MB, cold ${memory.rssColdMb} MB, steady ${memory.rssSteadyMb} MB`,
  )
  return {
    runs: mss,
    medianMs: Math.round(med * 10) / 10,
    matched: failed,
    total: parsed[0].total,
    ...(divergent > 0 ? { divergent } : {}),
    ...(unsupported.length ? { unsupported } : {}),
    ...(unsupportedRows ? { unsupportedRows } : {}),
    rowsPerSec: Math.round((parsed[0].total / (med / 1000)) * 10) / 10,
    memory,
  }
}

async function rsParseLeg() {
  const results = []
  for (let i = 0; i < RUNS; i++) {
    const wrapped = timeWrap(RS_BINARY(), ["parse", MAPS_DIR(), "--maps", MAPS_DIR()])
    const { stdout, stderr, wallMs, status, rssKbSamples } = await runAndCapturePolled(
      wrapped.cmd,
      wrapped.args,
      { wrapped: wrapped.cmd !== RS_BINARY() },
    )
    if (status !== 0) throw new Error(`rs parse failed: ${stderr}`)
    const m = stdout.match(/(\d+)\/(\d+)\/(\d+) files parsed/)
    if (!m) throw new Error(`rs parse: unparseable output: ${stdout.trim()}`)
    if (Number(m[1]) !== Number(m[3])) {
      throw new Error(
        `rs parse: only ${m[1]}/${m[3]} maps parsed — refusing to publish partial numbers`,
      )
    }
    results.push({
      wallMs,
      ok: Number(m[1]),
      total: Number(m[3]),
      rssKbSamples,
      peakKb: parsePeakRssKb(stderr),
    })
    log(`rs parse run ${i + 1}: ${wallMs} ms (${m[1]}/${m[3]})`)
  }
  const mss = results.map((r) => r.wallMs)
  const med = median(mss)
  const total = results[0].total
  // Peak: median across the 3 processes (each exact via the time wrap).
  const peaks = results.map((r) => r.peakKb).filter((k) => k !== null)
  // Poll samples for cold/steady: first and last sample per run, medians.
  const colds = results.map((r) => r.rssKbSamples[0]).filter((k) => k !== undefined)
  const steadies = results.map((r) => r.rssKbSamples[r.rssKbSamples.length - 1]).filter(
    (k) => k !== undefined,
  )
  const memory = {
    peakRssMb: peaks.length ? mb(median(peaks)) : null,
    rssColdMb: colds.length ? mb(median(colds)) : null,
    rssSteadyMb: steadies.length ? mb(median(steadies)) : null,
    rssPerMapFirstTouchMb:
      colds.length && steadies.length
        ? Math.round(((median(steadies) - median(colds)) / 1024 / total) * 1000) / 1000
        : null,
    mechanism: `peak: ${MEMORY_MECHANISMS.peak}; cold/steady: ${MEMORY_MECHANISMS.rs}`,
  }
  log(
    `rs parse: median ${med.toFixed(0)} ms, rss peak ${memory.peakRssMb} MB, cold ${memory.rssColdMb} MB, steady ${memory.rssSteadyMb} MB`,
  )
  return {
    runs: mss,
    medianMs: Math.round(med),
    matched: Math.min(...results.map((r) => r.ok)),
    total,
    perMapMeanMs: Math.round((med / total) * 100) / 100,
    note: "wall clock of the iscrs process (includes ~20 ms startup)",
    memory,
  }
}

async function rsCaptureLeg() {
  const tmpDir = mkdtempSync(resolve(os.tmpdir(), "wo20-capture-"))
  const outFile = resolve(tmpDir, "capture.jsonl")
  const runs = []
  let rows = 0
  let maps = 0
  let loadErrors = 0
  const runSamples = []
  const peaks = []
  for (let i = 0; i < RUNS; i++) {
    const wrapped = timeWrap(RS_BINARY(), ["capture", "--root", MAPS_DIR(), "-o", outFile])
    const { stdout, stderr, wallMs, status, rssKbSamples } = await runAndCapturePolled(
      wrapped.cmd,
      wrapped.args,
      { wrapped: wrapped.cmd !== RS_BINARY() },
    )
    if (status !== 0) throw new Error(`rs capture failed: ${stderr}`)
    const m = stdout.match(/captured (\d+) rows from (\d+) maps \((\d+) load errors\)/)
    if (!m) throw new Error(`rs capture: unparseable output: ${stdout.trim()}`)
    rows = Number(m[1])
    maps = Number(m[2])
    loadErrors = Number(m[3])
    runs.push(wallMs)
    runSamples.push(rssKbSamples)
    const peakKb = parsePeakRssKb(stderr)
    if (peakKb !== null) peaks.push(peakKb)
    log(`rs capture run ${i + 1}: ${wallMs} ms (${rows} rows)`)
  }
  rmSync(tmpDir, { recursive: true, force: true })
  const med = median(runs)
  const colds = runSamples.map((s) => s[0]).filter((k) => k !== undefined)
  const steadies = runSamples.map((s) => s[s.length - 1]).filter((k) => k !== undefined)
  const memory = {
    peakRssMb: peaks.length ? mb(median(peaks)) : null,
    rssColdMb: colds.length ? mb(median(colds)) : null,
    rssSteadyMb: steadies.length ? mb(median(steadies)) : null,
    mechanism: `peak: ${MEMORY_MECHANISMS.peak}; cold/steady: ${MEMORY_MECHANISMS.rs}`,
  }
  log(
    `rs capture: median ${med.toFixed(0)} ms, rss peak ${memory.peakRssMb} MB, cold ${memory.rssColdMb} MB, steady ${memory.rssSteadyMb} MB`,
  )
  return {
    runs,
    medianMs: Math.round(med),
    rows,
    maps,
    loadErrors,
    rowsPerSec: Math.round((rows / (med / 1000)) * 10) / 10,
    note: "iscrs capture wall clock: load + transliterate every corpus map's embedded tests in one process (includes corpus parse)",
    memory,
  }
}

function corpusCount() {
  return readdirSync(MAPS_DIR()).filter((f) => f.endsWith(".isc")).length
}

function goldenRows() {
  return readFileSync(GOLDEN_JSONL(), "utf8")
    .split("\n")
    .filter((l) => l.trim().length > 0).length
}

function fixtureRows() {
  return readFileSync(FIXTURE, "utf8")
    .split("\n")
    .filter((l) => l.trim().length > 0).length
}

async function main() {
  requireSiblings()
  if (!existsSync(FIXTURE)) {
    throw new Error(`fixture missing (${FIXTURE}) — run: node scripts/benchmarks/make-fixture.mjs`)
  }

  const legs = {
    // ---- corpus parse (B1) ----
    parse: {
      rs: await rsParseLeg(),
      ruby: runDriverLegs("ruby parse", RUBY_BIN, [
        "-I",
        RUBY_LIB(),
        resolve(import.meta.dirname, "parse-ruby.rb"),
        MAPS_DIR(),
      ]),
      ts: runDriverLegs("ts parse", process.execPath, [
        resolve(import.meta.dirname, "parse-ts.mjs"),
        TS_DIST(),
        MAPS_DIR(),
      ]),
      py: runDriverLegs("py parse", "python3", [
        resolve(import.meta.dirname, "parse-py.py"),
        PY_SRC(),
        MAPS_DIR(),
        LIBS_DIR(),
      ]),
    },
    // ---- golden replay (B3) ----
    goldenReplay: {
      rs: await rsCaptureLeg(),
      ruby: runDriverLegs("ruby replay golden", RUBY_BIN, [
        "-I",
        RUBY_LIB(),
        resolve(import.meta.dirname, "replay-ruby.rb"),
        MAPS_DIR(),
        LIBS_DIR(),
        GOLDEN_JSONL(),
      ]),
      ts: runDriverLegs("ts replay golden", process.execPath, [
        resolve(import.meta.dirname, "replay-ts.mjs"),
        TS_DIST(),
        MAPS_DIR(),
        LIBS_DIR(),
        GOLDEN_JSONL(),
      ]),
      py: runDriverLegs("py replay golden", "python3", [
        resolve(import.meta.dirname, "replay-py.py"),
        PY_SRC(),
        MAPS_DIR(),
        LIBS_DIR(),
        GOLDEN_JSONL(),
      ]),
    },
    // ---- fixed-input-set throughput (B2) ----
    fixtureThroughput: {
      ruby: runDriverLegs("ruby replay fixture", RUBY_BIN, [
        "-I",
        RUBY_LIB(),
        resolve(import.meta.dirname, "replay-ruby.rb"),
        MAPS_DIR(),
        LIBS_DIR(),
        FIXTURE,
      ]),
      ts: runDriverLegs("ts replay fixture", process.execPath, [
        resolve(import.meta.dirname, "replay-ts.mjs"),
        TS_DIST(),
        MAPS_DIR(),
        LIBS_DIR(),
        FIXTURE,
      ]),
      py: runDriverLegs("py replay fixture", "python3", [
        resolve(import.meta.dirname, "replay-py.py"),
        PY_SRC(),
        MAPS_DIR(),
        LIBS_DIR(),
        FIXTURE,
      ]),
    },
  }

  // rs fixture throughput derives from the capture leg (documented).
  legs.fixtureThroughput.rs = {
    rowsPerSec: legs.goldenReplay.rs.rowsPerSec,
    derivedFrom: "goldenReplay.rs (iscrs capture); rs has no batch transliteration CLI",
    memory: {
      note: "shared process with goldenReplay.rs — see that leg's memory entry",
    },
  }

  for (const leg of Object.values(legs.parse)) {
    if (leg.perMapMeanMs === undefined) {
      leg.perMapMeanMs = Math.round((leg.medianMs / leg.total) * 100) / 100
    }
  }

  const versions = runtimeVersions()
  const data = {
    schema: 2,
    generatedAt: new Date().toISOString(),
    methodology: {
      runs: RUNS,
      aggregation: "median",
      serial: true,
      note: "clean serial runs — one runtime at a time, nothing else executing (maps/docs/parity/README.md §A.8)",
      memory: {
        unit: "MB (2^20 bytes), one decimal",
        definitions: {
          peakRssMb:
            "maximum resident set size of the whole leg process (exact: /usr/bin/time wrap)",
          rssColdMb: "RSS right after boot + engine/registry load, before the first work pass",
          rssSteadyMb: "RSS after the final measured pass",
          rssPerMapFirstTouchMb:
            "(parse legs) RSS growth of the first corpus sweep — every map touched exactly once — divided by the map count",
        },
        mechanisms: {
          rs: "peak via the /usr/bin/time wrap; cold/steady via ps -o rss= sampling of the iscrs child (approximate)",
          ruby: "peak via the /usr/bin/time wrap; cold/steady via in-process ps -o rss= samples in the driver",
          ts: "peak via the /usr/bin/time wrap; cold/steady via in-process process.memoryUsage().rss samples in the driver",
          py: "peak via the /usr/bin/time wrap; cold/steady via in-process ps -o rss= samples in the driver",
        },
      },
    },
    machine: machineProfile(),
    runtimeHeads: {
      rs: {
        repo: "interscript/interscript-rs",
        ref: "main",
        sha: headSha(SIBLINGS.rs),
        version: versions.rs,
        path: SIBLINGS.rs,
      },
      ts: {
        repo: "interscript/interscript-ts",
        ref: "main",
        sha: headSha(SIBLINGS.ts),
        version: versions.ts,
        path: SIBLINGS.ts,
      },
      ruby: {
        repo: "interscript/interscript-ruby",
        ref: "main",
        sha: headSha(SIBLINGS.ruby),
        version: versions.ruby,
        path: SIBLINGS.ruby,
      },
      py: {
        repo: "interscript/interscript-ruby (py ISC engine tree)",
        ref: "wo17/py-override-placement",
        sha: headSha(SIBLINGS.py),
        version: versions.py,
        path: SIBLINGS.py,
        note: "the py ISC engine ships on this unmerged branch of the interscript-ruby repo; interscript-py main still carries the legacy .imp engine and cannot run the ISC corpus",
      },
    },
    corpus: {
      maps: corpusCount(),
      goldenRows: goldenRows(),
      fixtureRows: fixtureRows(),
      sha: headSha(SIBLINGS.maps),
    },
    ...legs,
  }

  mkdirSync(resolve(REPO_ROOT, "src", "data"), { recursive: true })
  writeFileSync(OUT, JSON.stringify(data, null, 2) + "\n")
  console.log(`[bench] wrote ${OUT}`)
}

try {
  await main()
} catch (e) {
  console.error("[bench] FAILED:", e.message)
  process.exit(1)
}
