# MemBench port

The 20 scenario files in `scenarios/` are taken from drscrewdriver/dsh-prime-memory (MIT, see `LICENSE` in this
directory) at commit `7cc0ee26355a564bafb1221f9ea3f9499a64ce5e` (`SOURCE_SHA`). Each scenario is a teach phase (one chat per
message) followed by probes with a gold answer, the stale answers that must not be given, and a judging rubric.
`bench/run-mb.mjs` runs them against the agent arms, `bench/judge-mb.mjs` and `bench/score-mb.py` score them, and
`bench/run-noise.mjs` reuses three of them for the work-noise interference test.

MemBench is used as a validation set: results on it are reported, but rules in pa-mem are never tuned on its items.
