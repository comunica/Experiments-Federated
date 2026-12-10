# Results of December 2026

Run of the [LargeRDFBench experiment](../../experiments/largerdfbench) on 9 and 10 December 2026, which is shown on https://comunica.dev/performance/:
the full FedBench part of LargeRDFBench, with 9 datasets of 164.6 million triples in total, and the 23 queries S1 to S14 and C1 to C9.

| Directory | Sources | Round-trip delay |
|---|---|---|
| `qlever` | QLever 0.7.0 | - |
| `oxigraph` | Oxigraph 0.5.13 | - |
| `oxigraph-20ms` | Oxigraph 0.5.13 | 20 ms |
| `oxigraph-50ms` | Oxigraph 0.5.13 | 50 ms |
| `oxigraph-100ms` | Oxigraph 0.5.13 | 100 ms |

The federation engines are Comunica in four configurations, with COUNT queries or ASK queries, each without and with VoID descriptions of the sources, of which COUNT + VoID is its default configuration (see [Combinations](../../experiments/largerdfbench/README.md#combinations)),
and FedX of RDF4J 6.1.0.
Comunica ran from the `next` image of `next/minor` at commit `1b53098072`, which is not a release.

Each source and the federation engine ran in their own container, limited to one CPU core.
Queries time out after 300 seconds, and run in 1 warmup round and 3 measured rounds.

## Files

Each directory has:

- `plot_time` (CSV, TeX and SVG): the mean execution time of each query per federation engine, on a logarithmic axis, with a star at the mean time to the first result.
- `plot_requests` (CSV, TeX and SVG): the mean number of HTTP requests that the federation engine sent to the sources for each query.

Queries that failed in any measured round of an engine have no bar for that engine.

This directory also has `results.json`, the results as shown on comunica.dev, with the median times.

The plots were made with `npm run plot -- ../../results/2026-12` and `results.json` with `npm run report -- ../../results/2026-12/results.json`, in `experiments/largerdfbench`.

## Summary

The geometric mean of the median execution times over the queries that all engines answered, and their sum between brackets:

| Sources | Queries | Comunica (COUNT + VoID), default | Comunica (COUNT) | Comunica (ASK) | Comunica (ASK + VoID) | FedX |
|---|---|---|---|---|---|---|
| QLever | 18 | 552 ms (20 s) | 606 ms (22 s) | 598 ms (22 s) | 579 ms (20 s) | 4.3 s (898 s) |
| Oxigraph | 22 | 479 ms (28 s) | 765 ms (52 s) | 361 ms (36 s) | 447 ms (27 s) | 780 ms (180 s) |
| Oxigraph, 20 ms | 22 | 649 ms (32 s) | 1.1 s (54 s) | 571 ms (38 s) | 613 ms (30 s) | 990 ms (448 s) |
| Oxigraph, 50 ms | 20 | 750 ms (28 s) | 1.2 s (48 s) | 732 ms (35 s) | 750 ms (29 s) | 1.3 s (170 s) |
| Oxigraph, 100 ms | 19 | 1.1 s (33 s) | 1.6 s (52 s) | 1.1 s (40 s) | 1.1 s (32 s) | 2.5 s (329 s) |

Comunica answered all queries in all configurations.
Over each type of sources, the engines that answered a query without a LIMIT returned the same results for it, and the 4 queries with a LIMIT (C1, C4, C5 and C9) returned as many results as their LIMIT.

FedX did not answer these queries:

| Sources | Queries | Cause |
|---|---|---|
| QLever | C3, C4, C5, C6, C9 | Timeouts |
| Oxigraph | C5 | Errors of the sources while writing their responses (`Resource temporarily unavailable`) |
| Oxigraph, 20 ms | C5 | Timeouts and errors |
| Oxigraph, 50 ms | C4, C5, C9 | Mostly timeouts |
| Oxigraph, 100 ms | C4, C5, C9, S14 | Mostly timeouts; S14 failed in 1 of the 3 rounds |

The FedX endpoint reports these failures as invalid SPARQL JSON results, so that `query-times.csv` of the experiment does not tell timeouts and errors apart; they are in `logs/cli-federator-stderr.txt` of the combinations.

## Notes

- C7 returns 134 results over Oxigraph instead of the 112 of the LargeRDFBench results:
  the datasets state some coordinates both as `xsd:float` and as `xsd:double`, which `DISTINCT` keeps apart.
  Without their datatypes, both have 92 distinct results.
  Over QLever, all engines return 92 results, as QLever merges literals with the same value and different datatypes (see [QLever](../../experiments/largerdfbench/README.md#qlever-sources)).
  [`report.js`](../../experiments/largerdfbench/report.js) therefore expects 134 results over Oxigraph and 92 over QLever.
- FedX is slow over QLever, as QLever evaluates the `VALUES` clauses with `UNDEF` of the bound joins of FedX by reading all triples of the predicate of the pattern (see [QLever](../../experiments/largerdfbench/README.md#qlever-sources)).
  For S9, one such request to GeoNames took 117 seconds, while Comunica answered S9 over QLever in 0.24 seconds.
- Comunica with COUNT queries spends about 3 seconds on C7, C8, S6 and S7 over Oxigraph, as its COUNT queries to GeoNames and DBPedia-Subset take longer than its `countTimeout` of 3 seconds.
  It then prunes these sources with ASK queries instead, but only for that query, as the cache is invalidated before each query.
- Generating the VoID descriptions took 588 seconds for GeoNames over Oxigraph, and 50 seconds over QLever.
  These descriptions add 0.7 MB to the data transferred of a query.
