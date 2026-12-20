#!/usr/bin/env python
"""Corpus parse timing (py leg): the wasm engine's load over every
corpus .isc, with MapLoader walking each map's dependency closure over
maps/ + libs/ (the engine the package ships by default since
interscript-py#63), in-process, RUNS runs. Methodology follows
maps/docs/parity/README.md §A.8 (median-of-3, clean serial runs).

Usage: python3 parse-py.py <py_src_dir> <maps_dir> <libs_dir>

Memory sampling (see README "Memory instrumentation"): current RSS in KB
via `ps -o rss=` (macOS has no /proc; ps reports KB on macOS and Linux),
emitted on stderr outside the timed sections. `resource.getrusage(...)
ru_maxrss` is a high-water mark (it never decreases), so it cannot
sample the steady state and is not used here; peak RSS comes from the
orchestrator's external `/usr/bin/time` wrap.
"""

import os
import subprocess
import sys
import time
from pathlib import Path

RUNS = 3

py_src, maps_dir, libs_dir = sys.argv[1], sys.argv[2], sys.argv[3]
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

d = Path(maps_dir)
libd = Path(libs_dir)
files = sorted(d.glob("*.isc"))
assert files, f"no .isc files under {maps_dir}"

print(f"rss cold {rss_kb()}", file=sys.stderr)

for run in range(RUNS):
    t0 = time.perf_counter()
    ok = 0
    with WasmEngine() as engine:
        loader = MapLoader(engine, [d, libd])
        for f in files:
            try:
                loader.load(f.stem)  # parses it and its closure
                ok += 1
            except Exception as e:  # noqa: BLE001 - report and continue
                message = str(e)
                if "unsupported" in message:
                    # By construction of the wasm facade (ML funcall maps) —
                    # recorded by the orchestrator, not a harness failure.
                    print(f"UNSUPPORTED {f.stem}: {message.splitlines()[0]}", file=sys.stderr)
                else:
                    print(f"FAIL {f.name}: {message.splitlines()[0]}", file=sys.stderr)
    t1 = time.perf_counter()
    print(f"py parse {ok}/{len(files)} maps in {(t1 - t0) * 1000:.1f} ms")
    if run == 0:
        print(f"rss firstpass {rss_kb()}", file=sys.stderr)

print(f"rss steady {rss_kb()}", file=sys.stderr)
