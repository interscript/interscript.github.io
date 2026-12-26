#!/usr/bin/env python3
"""Throughput leg for the competitor benchmark: the unidecode and anyascii columns.

The orchestrator invokes this as:

    python3 legs.py <jobs.json>

after `pip install unidecode anyascii`.

jobs.json: [{"id", "text": "<path>", "samples": [...]}]
prints one JSON object on stdout: the two libraries' versions, then per
group the measured chars/sec (median of 3 passes over the same text) and
the library's output for each sample string.
"""

import json
import platform
import sys
import time
from importlib import metadata

import anyascii as anyascii_mod
import unidecode as unidecode_mod

RUNS = 3

LIBS = {
    "unidecode": lambda s: unidecode_mod.unidecode(s),
    "anyascii": lambda s: anyascii_mod.anyascii(s),
}


def version(distribution: str) -> str:
    try:
        return metadata.version(distribution)
    except metadata.PackageNotFoundError:
        return "unknown"


def main() -> None:
    jobs = json.load(open(sys.argv[1], encoding="utf-8"))
    out = {
        "python": platform.python_version(),
        "versions": {
            "unidecode": version("unidecode"),
            "anyascii": version("anyascii"),
        },
        "libraries": {},
    }

    for name, fn in LIBS.items():
        groups = {}
        for job in jobs:
            text = open(job["text"], encoding="utf-8").read()
            fn(text[:2000])  # warm-up

            times = []
            for _ in range(RUNS):
                t0 = time.perf_counter()
                fn(text)
                times.append(time.perf_counter() - t0)
            median = sorted(times)[RUNS // 2]

            groups[job["id"]] = {
                "charsPerSec": round(len(text) / median),
                "medianMs": round(median * 1000, 1),
                "samples": [fn(s) for s in job["samples"]],
            }
        out["libraries"][name] = {"groups": groups}

    print(json.dumps(out, ensure_ascii=False))


if __name__ == "__main__":
    main()
