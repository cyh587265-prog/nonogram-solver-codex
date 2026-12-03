# Nonogram candidate

The 3,240-byte [main.ts](main.ts) solved **46/48 held-out large puzzles**, compared with **41/48** for the 8,617-byte [original](main.orig.ts). It recovered five held-out puzzles and retained every baseline solve. The comparison used the local original because the submitted 3,557-byte file was unavailable.

| Fresh 60–70 puzzles | Original | Candidate |
|---|---:|---:|
| Development | 17/20 | 18/20 |
| Held-out large draws | 28/32 | 31/32 |
| Large puzzles in four further ten-puzzle draws | 13/16 | 15/16 |
| All large puzzles | 58/68 | 64/68 |

**Practice** scored 10/10 and 10,000/10,000 points on each run in 5.652 s and 5.595 s. All ten output files matched byte for byte. On the four fresh complete draws, the candidate solved 9/10, 10/10, 10/10 and 10/10 in 28.94, 7.68, 7.28 and 10.46 seconds respectively. A separate stress batch combined the first six practice puzzles with four known baseline misses. It finished in 38.22 s, solved 7/10 and peaked at 377.2 MiB RSS.

The first search uses the original paired-strip constraints and branches on tile patterns. If it exhausts its deterministic budget, the solver shifts the tiling one column and can branch on the combined probability of patterns sharing a cell value. Belief propagation uses dense state indices and scans surviving transitions. The self-contained file embeds its solver source with Brotli compression and uses only Node built-ins.

**Reproduction.** Model `gpt-6.2-astra`, Node v22.23.5. Run `/tmp/nonode/package/bin/node benchmark.mjs /root/nonogram-opt/kit`. All fresh draws used the kit’s `generate(streamFor(seed, 'instance', k), k)` and official checker. Seeds were lowercase hex padded to 64 digits. For zero-based puzzle index `i`, development used `0xf3ab91 + i` and held-out large draws used `0x61a7ec + i`, both with `k = 6 + i % 4`. The four complete draws used one seed each from `0xa45d70` through `0xa45d73`, with `k = 0…9`.

Candidate SHA-256 `94115de92cc9316eca6896d213da8aed1480fbb26a8e08cb80b1c7f18839918d`.
