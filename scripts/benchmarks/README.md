# Benchmarks

Reproducible runtime benchmarks behind the `/benchmarks` page. Every
number on the page comes out of these scripts; the generated data file
(`src/data/benchmarks.json`) is committed but **never hand-edited** —
regenerate it and commit the result.

## Requirements: sibling checkouts

The scripts read the four runtime engines and the map corpus from
sibling checkouts in the monorepo layout (`~/src/interscript/` by
default, one directory above this repo). This is a hard requirement —
the engines under test are the actual runtime trees, not npm installs:

| Tree             | Default sibling path    | State required                                                                                                            |
| ---------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| map corpus       | `../maps`               | `maps/maps/*.isc` + `maps/libs/*.isc`                                                                                     |
| interscript-rs   | `../interscript-rs`     | release build: `cargo build --release`                                                                                    |
| interscript-ts   | `../interscript-ts`     | built dist: `npm ci && npm run build`                                                                                     |
| interscript-ruby | `../interscript-ruby`   | lib tree (run with `ruby -I <tree>/lib`)                                                                                  |
| py engine        | `../interscript-py`     | a checkout of `interscript-py` (the package source at `<tree>/src`; the legs drive its wasm engine explicitly); the `python3` that runs the legs needs `pip install "wasmtime>=25,<52"` 

Every location can be overridden with `INTERSCRIPT_MAPS`,
`INTERSCRIPT_RS`, `INTERSCRIPT_TS`, `INTERSCRIPT_RUBY`, and
`INTERSCRIPT_PY` environment variables. The ruby legs use the `ruby`
interpreter by default; override with `RUBY_BIN` when the engine under
test requires a specific toolchain (the interscript-ruby CI matrix
covers 3.3 and 3.4 — run the ruby legs on a covered version; the
machine profile in the generated data records which binary ran).

> The py legs run the package's shipped wasm engine (`interscript.wasm.WasmEngine`
> embedded in `interscript-py` — the fallback engine since interscript-py 0.3.0,
> when the native PyO3 extension became the default; the host regexp executor
> is removed). The interpreter that runs them needs the `wasmtime` package.
> The generated data records the exact tree and commit for every runtime.

Note on rs's engine dependency: the rs checkout takes `parsanol` from
crates.io (1.5.6 at the time of writing); the build is a plain
`cargo build --release`. If a checkout pins a local path instead, point
it at the matching crates.io release (code-identical) and record the
deviation when publishing.

## Methodology

Follows the parity audit's timing protocol
(`maps/docs/parity/README.md` §A.8): median-of-3 runs, **clean serial
execution** — one runtime at a time, nothing else running on the
machine. In-process timing for ruby/ts/py (`Process.clock_gettime` /
`performance.now()` / `perf_counter` around the sweep), wall clock for
the rs CLI legs (`iscrs parse`, `iscrs capture` — adds ~20 ms process
startup). Replay legs do one unmeasured warmup pass before the measured
passes so lazy compilation settles.

Legs:

1. **Corpus parse** — each runtime's native parse entry over every
   `maps/maps/*.isc` (py with a dependency resolver over maps+libs, its
   bare entry cannot take the corpus alone — parity README G12).
2. **Golden replay** — every row of the RS golden capture
   (`interscript-rs/tests/golden/isc-wf0.jsonl`) through each runtime.
   rs's number is `iscrs capture` (load + transliterate every corpus
   map's embedded tests in one process, includes parse).
3. **Fixed-input throughput** — the committed fixture
   (`fixtures/input-set.jsonl`, every 25th golden row, sampled once and
   frozen) through each runtime. rs has no batch transliteration CLI, so
   its throughput is derived from the capture leg and marked as such.

## Memory instrumentation

Every leg carries three RSS measures, published in MB (2^20 bytes, one
decimal — same unit convention as the rs benchmark protocol,
`interscript-rs docs/benchmarks/PROTOCOL.md` §Peak RSS):

- **`peakRssMb`** — maximum resident set size of the whole leg process.
  Captured **externally** by executing the leg under
  `/usr/bin/time` (`-l` on macOS, `-v` on GNU/Linux) and parsing
  `maximum resident set size` (bytes on macOS, kbytes on GNU time). This
  is the exact, cross-runtime-comparable measure: it includes the
  interpreter/engine baseline, so cross-runtime deltas are indicative
  only and per-runtime trends over time are the primary signal.
- **`rssColdMb`** — process RSS right after boot + engine/registry load,
  **before** the first work pass (for the replay legs: after the corpus
  preload; for the parse legs: after the engine import, before any map
  is parsed).
- **`rssSteadyMb`** — process RSS after the final measured pass.
- **`rssPerMapFirstTouchMb`** (parse legs only) — the RSS growth of the
  first corpus sweep (every map touched exactly once) divided by the map
  count: the per-map first-touch footprint.

Mechanism per runtime:

| Runtime | Peak RSS | Cold/steady RSS |
| ------- | -------- | --------------- |
| rs      | `/usr/bin/time` wrap of the `iscrs` process (exact) | `ps -o rss=` sampling of the `iscrs` child from the orchestrator, every 500 ms; first sample ≈ cold, last sample before exit ≈ steady (approximate — a compiled binary has no in-process sampler; under the wrap the child pid is resolved via `pgrep -P`) |
| ruby    | `/usr/bin/time` wrap (exact) | in-process `ps -o rss= -p $$` samples in the driver, emitted on stderr outside the timed sections |
| ts      | `/usr/bin/time` wrap (exact) | in-process `process.memoryUsage().rss` (node-native) samples in the driver, emitted on stderr outside the timed sections |
| py      | `/usr/bin/time` wrap (exact) | in-process `ps -o rss= -p <pid>` samples in the driver, emitted on stderr outside the timed sections |

Notes on rejected mechanisms: `resource.getrusage(...).ru_maxrss`
(python) and `process.resourceUsage().maxRSS` (node) are high-water
marks — they never decrease, so they can report a peak but cannot sample
the steady state; ruby core exposes no rusage API at all. Using the
external `/usr/bin/time` wrap for the peak of **every** runtime keeps one
comparable mechanism instead of four per-runtime units (macOS reports
ru_maxrss in bytes, GNU time in kbytes — the orchestrator normalizes
both). The replay drivers also emit an intermediate `rss firstpass`
sample (after the warmup pass); it is used for the parse legs'
first-touch derivation and recorded internally for the replay legs.

## Files

- `config.mjs` — sibling-path resolution, machine profile, medians
- `parse-ruby.rb` / `parse-ts.mjs` / `parse-py.py` — corpus parse legs
- `replay-ruby.rb` / `replay-ts.mjs` / `replay-py.py` — jsonl replay
  legs (golden + fixture via argument)
- `make-fixture.mjs` — regenerate the fixed input set from the golden
  capture (run once; the fixture is committed)
- `generate.mjs` — the orchestrator: runs every leg serially, aggregates
  medians, writes `src/data/benchmarks.json`
- `fixtures/input-set.jsonl` — the frozen fixed input set

## Run

```sh
# one-time (or when deliberately re-freezing the input set):
node scripts/benchmarks/make-fixture.mjs

# full regeneration (~30-60 min of clean serial runs):
node scripts/benchmarks/generate.mjs
```

Then commit `src/data/benchmarks.json` together with the runtime
changes it measures. CI runs `astro check` + build, which fail if the
page references data that does not exist.

## Competitor benchmark (ICU, unidecode, AnyAscii)

`scripts/benchmarks/competitors/` measures Interscript's native engine
against general-purpose transliteration libraries on the same script's
text. The generated data is `src/data/benchmarks-competitors.json`
(schema 1; never hand-edited — regenerate it).

What is compared, per script group (`competitors/groups.mjs` — Cyrillic,
Greek, Devanagari, Arabic, Hebrew, Thai, Han, Hangul, Georgian, Armenian):

| column | library | call |
| ------ | ------- | ---- |
| interscript | Interscript (Ruby native engine, the installed gem) | `Interscript.transliterate(map, text)` — the group's map is the one with the most golden rows for its script pair |
| icu | ICU (`uconv`) | `uconv -x <ICU transform>` (the generic script-level transform, e.g. `Cyrillic-Latin`) |
| unidecode | Python `unidecode` | `unidecode.unidecode(text)` |
| anyascii | Python `anyascii` | `anyascii.anyascii(text)` |

The input is the golden capture's own text for that script pair: every
`src` of the pair's rows, unique, concatenated with newlines, repeated to
`BENCH_TARGET_CHARS` (default 300 000) characters.

- **throughput** — chars/sec, median of 3 measured passes after a warm-up
  pass. In-process for ruby/python; ICU is `uconv` wall clock for the
  whole text (includes ~20 ms process startup).
- **coldStartMs** — wall clock of a fresh process: start the interpreter
  or CLI, load the library, transliterate the first sample (median of 3).
- **samples** — each library's output for the group's word-length golden
  rows (the `sampleMap` rows); the outputs differ because the libraries
  encode different rules.
- **coverage** — Interscript's system/authority counts (from
  `src/data/maps-catalogue.json`), ICU's transliterator count (`uconv -L`),
  and what the two ASCII folders are.

**Fairness.** The comparison is script-level: Interscript maps are
per-authority standards (ISO, BGN/PCGN, ALA-LC, UN, ODNI, …) — one map
per standard and language; ICU ships script-level transliterators (plus
a few authority variants such as `Russian-Latin/BGN`); unidecode and
anyascii are lossy ASCII-folding tables. Throughput says nothing about
output equality — see the samples and `/compare` for the standards.

Requirements: node, a `ruby` with `gem install interscript`, a `python3`
with `unidecode` and `anyascii` installed, `uconv` (Debian/Ubuntu
`icu-devtools`, macOS `brew install icu4c`), and an interscript-rs
checkout for the golden capture (`../interscript-rs` by default, or
`INTERSCRIPT_RS`). Overrides: `RUBY_BIN`, `PYTHON_BIN`, `UCONV_BIN`,
`INTERSCRIPT_RUBY_LIB` (run Interscript from a checkout's `lib/` instead
of the installed gem), `BENCH_TARGET_CHARS`.

Run it on a quiet machine (clean serial runs) or use the CI workflow:

```sh
node scripts/benchmarks/competitors/generate.mjs

# or: dispatch .github/workflows/bench-competitors.yml on a branch/ref,
# download the `benchmarks-competitors` artifact, commit
# src/data/benchmarks-competitors.json
```
