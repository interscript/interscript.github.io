#!/usr/bin/env python
"""Transliteration replay (py leg): execute every row of a jsonl row
set ({"map", "src", "out"}) through the wasm engine, in-process, RUNS
runs (the engine the package ships by default since interscript-py#63).
The corpus load is setup (unmeasured); only the transliteration loop is
timed. Reports rows/sec and the exact-match count.

Usage: python3 replay-py.py <py_src_dir> <maps_dir> <libs_dir> <rows.jsonl>

Memory sampling (see README "Memory instrumentation"): current RSS in KB
via `ps -o rss=` (macOS has no /proc), emitted on stderr outside the
timed sections — cold after the corpus load, steady after the final pass.
`resource.getrusage(...) ru_maxrss` is a high-water mark, so it cannot
sample the steady state; peak RSS comes from the orchestrator's external
`/usr/bin/time` wrap.
"""

import json
import os
import subprocess
import sys
import time
from pathlib import Path

RUNS = 3

py_src, maps_dir, libs_dir, rows_path = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
sys.path.insert(0, py_src)


def rss_kb() -> int:
    out = subprocess.run(
        ["ps", "-o", "rss=", "-p", str(os.getpid())],
        capture_output=True,
        text=True,
        check=True,
    ).stdout
    return int(out.strip() or 0)


from interscript.loader import MapLoader  # noqa: E402
from interscript.wasm import WasmEngine  # noqa: E402

rows = [
    json.loads(line)
    for line in Path(rows_path).read_text(encoding="utf-8").splitlines()
    if line.strip()
]
assert rows, f"no rows in {rows_path}"

d = Path(maps_dir)
libd = Path(libs_dir)

unsupported_maps: set[str] = set()

with WasmEngine() as engine:
    loader = MapLoader(engine, [d, libd])
    # Setup (unmeasured): the whole corpus through the loader, dependencies
    # first — the same closure the host engine's corpus parse covers.
    for name in sorted({p.stem for p in d.glob("*.isc")}):
        try:
            loader.load(name)
        except Exception as e:  # noqa: BLE001 - recorded; its rows are not applicable
            unsupported_maps.add(name)
            print(f"UNSUPPORTED {name}: {str(e).splitlines()[0]}", file=sys.stderr)

    print(f"rss cold {rss_kb()}", file=sys.stderr)

    # Unmeasured warmup pass (first-touch execution paths settle here).
    for row in rows:
        try:
            engine.transliterate(row["map"], row["src"])
        except Exception:  # noqa: BLE001
            continue

    print(f"rss firstpass {rss_kb()}", file=sys.stderr)

    for run in range(RUNS):
        matched = 0
        errors = 0
        skipped = 0
        t0 = time.perf_counter()
        for row in rows:
            if row["map"] in unsupported_maps:
                skipped += 1
                continue
            try:
                out = engine.transliterate(row["map"], row["src"])
            except Exception:  # noqa: BLE001 - unexecutable rows still cost the attempt
                errors += 1
                continue
            if out == row["out"]:
                matched += 1
        t1 = time.perf_counter()
        ms = (t1 - t0) * 1000
        print(
            f"py replay {matched}/{len(rows)} rows in {ms:.1f} ms ({len(rows) / (ms / 1000):.0f} rows/s)"
        )
        divergent = len(rows) - matched - errors - skipped
        if skipped:
            print(f"unsupported_rows {skipped}", file=sys.stderr)
        if divergent or errors:
            print(
                f"divergent {divergent} exec_errors {errors}",
                file=sys.stderr,
            )

print(f"rss steady {rss_kb()}", file=sys.stderr)
