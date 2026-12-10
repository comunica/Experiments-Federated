# LargeRDFBench Experiment

This experiment compares federation engines on the full FedBench part of [LargeRDFBench](https://github.com/dice-group/LargeRDFBench):
9 datasets with 165 million triples, each behind its own SPARQL endpoint, and the 23 queries S1 to S14 and C1 to C9.
The sources run on the same machine as the federation engine, and, in some combinations, behind a [network delay](#network-delay).
It was created with [jbr](https://github.com/rubensworks/jbr.js) and its [LargeRDFBench experiment](https://github.com/rubensworks/jbr.js/tree/master/packages/experiment-largerdfbench),
which downloads the datasets (as HDT files), queries and expected results from the [LargeRDFBench Interoperable Edition](https://zenodo.org/records/22140177).

## Combinations

| Combination | Name | Federation engine | Sources | Round-trip delay |
|---|---|---|---|---|
| `combination_0` | `comunica-oxigraph` | Comunica with its default configuration: cardinalities from COUNT queries, which fall back to ASK queries for sources that do not answer them in time | Oxigraph | - |
| `combination_1` | `comunica-ask-oxigraph` | Comunica without COUNT queries, which prunes sources with ASK queries ([`config-ask.json`](../../input_common/comunica/config-ask.json)) | Oxigraph | - |
| `combination_2` | `comunica-void-oxigraph` | Comunica with its default configuration over the [VoID descriptions](#void-descriptions) of the sources: cardinalities from these, and from COUNT queries for the patterns that these do not cover | Oxigraph | - |
| `combination_3` | `comunica-ask-void-oxigraph` | Comunica without COUNT queries over the VoID descriptions of the sources: cardinalities from these, and ASK queries to prune sources | Oxigraph | - |
| `combination_4` | `fedx-oxigraph` | [FedX](https://rdf4j.org/documentation/programming/federation/) of RDF4J 6.1.0 with its default configuration, behind [a minimal SPARQL endpoint](../../input_common/fedx/src/main/java/experiments/FedxEndpoint.java) | Oxigraph | - |
| `combination_5` | `comunica-qlever` | Comunica with COUNT queries | QLever | - |
| `combination_6` | `comunica-ask-qlever` | Comunica with ASK queries | QLever | - |
| `combination_7` | `comunica-void-qlever` | Comunica over VoID descriptions, with COUNT queries | QLever | - |
| `combination_8` | `comunica-ask-void-qlever` | Comunica over VoID descriptions, with ASK queries | QLever | - |
| `combination_9` | `fedx-qlever` | FedX | QLever | - |
| `combination_10` | `comunica-oxigraph-20ms` | Comunica with COUNT queries | Oxigraph | 20 ms |
| `combination_11` | `comunica-ask-oxigraph-20ms` | Comunica with ASK queries | Oxigraph | 20 ms |
| `combination_12` | `comunica-void-oxigraph-20ms` | Comunica over VoID descriptions, with COUNT queries | Oxigraph | 20 ms |
| `combination_13` | `comunica-ask-void-oxigraph-20ms` | Comunica over VoID descriptions, with ASK queries | Oxigraph | 20 ms |
| `combination_14` | `fedx-oxigraph-20ms` | FedX | Oxigraph | 20 ms |
| `combination_15` | `comunica-oxigraph-50ms` | Comunica with COUNT queries | Oxigraph | 50 ms |
| `combination_16` | `comunica-ask-oxigraph-50ms` | Comunica with ASK queries | Oxigraph | 50 ms |
| `combination_17` | `comunica-void-oxigraph-50ms` | Comunica over VoID descriptions, with COUNT queries | Oxigraph | 50 ms |
| `combination_18` | `comunica-ask-void-oxigraph-50ms` | Comunica over VoID descriptions, with ASK queries | Oxigraph | 50 ms |
| `combination_19` | `fedx-oxigraph-50ms` | FedX | Oxigraph | 50 ms |
| `combination_20` | `comunica-oxigraph-100ms` | Comunica with COUNT queries | Oxigraph | 100 ms |
| `combination_21` | `comunica-ask-oxigraph-100ms` | Comunica with ASK queries | Oxigraph | 100 ms |
| `combination_22` | `comunica-void-oxigraph-100ms` | Comunica over VoID descriptions, with COUNT queries | Oxigraph | 100 ms |
| `combination_23` | `comunica-ask-void-oxigraph-100ms` | Comunica over VoID descriptions, with ASK queries | Oxigraph | 100 ms |
| `combination_24` | `fedx-oxigraph-100ms` | FedX | Oxigraph | 100 ms |
| `combination_25` | `comunica-qlever-20ms` | Comunica with COUNT queries | QLever | 20 ms |
| `combination_26` | `comunica-ask-qlever-20ms` | Comunica with ASK queries | QLever | 20 ms |
| `combination_27` | `comunica-void-qlever-20ms` | Comunica over VoID descriptions, with COUNT queries | QLever | 20 ms |
| `combination_28` | `comunica-ask-void-qlever-20ms` | Comunica over VoID descriptions, with ASK queries | QLever | 20 ms |
| `combination_29` | `fedx-qlever-20ms` | FedX | QLever | 20 ms |
| `combination_30` | `comunica-qlever-50ms` | Comunica with COUNT queries | QLever | 50 ms |
| `combination_31` | `comunica-ask-qlever-50ms` | Comunica with ASK queries | QLever | 50 ms |
| `combination_32` | `comunica-void-qlever-50ms` | Comunica over VoID descriptions, with COUNT queries | QLever | 50 ms |
| `combination_33` | `comunica-ask-void-qlever-50ms` | Comunica over VoID descriptions, with ASK queries | QLever | 50 ms |
| `combination_34` | `fedx-qlever-50ms` | FedX | QLever | 50 ms |
| `combination_35` | `comunica-qlever-100ms` | Comunica with COUNT queries | QLever | 100 ms |
| `combination_36` | `comunica-ask-qlever-100ms` | Comunica with ASK queries | QLever | 100 ms |
| `combination_37` | `comunica-void-qlever-100ms` | Comunica over VoID descriptions, with COUNT queries | QLever | 100 ms |
| `combination_38` | `comunica-ask-void-qlever-100ms` | Comunica over VoID descriptions, with ASK queries | QLever | 100 ms |
| `combination_39` | `fedx-qlever-100ms` | FedX | QLever | 100 ms |

The combinations are generated from [`combinations.js`](combinations.js): one for each federation engine over each type of sources, and one for each federation engine over each type of sources with each delay.
The combinations over QLever with a delay come last, as they were added after the first run, so that the earlier combinations kept their index.

## Setup

* Each dataset is served by its own endpoint, on ports 4001 to 4009:
  * [Oxigraph](https://github.com/oxigraph/oxigraph) 0.5.13 in read-only mode.
    Its store in `generated/oxigraph/<dataset>/` is loaded once, by streaming the triples of the HDT file through `hdt2rdf` of [hdt-cpp](https://github.com/rdfhdt/hdt-cpp) into the bulk loader of Oxigraph.
    `hdt2rdf` writes the terms as stored in the HDT file, and some are not valid N-Triples, such as the literal `"@Seven\"@en"@Seven"@en` in DBPedia-Subset, which Oxigraph and QLever reject.
    [`repair-ntriples.js`](../../input_common/repair-ntriples.js) rewrites these triples as valid N-Triples in between, and reports how many it changed.
  * Or [QLever](https://github.com/ad-freiburg/qlever) 0.7.0, from [its package repository](https://packages.qlever.dev) ([`Dockerfile-qlever`](../../input_common/dockerfiles/Dockerfile-qlever)).
    Its index in `generated/qlever/<dataset>/` is built once in the same way, with the settings of [experiments-centralized](https://github.com/comunica/experiments-centralized).
    See [QLever sources](#qlever-sources) for how it is configured.

  All combinations with the same type of sources use the same stores.
* The federation engine is a SPARQL endpoint on port 3001 over the 9 endpoints, or, with a delay, over [proxies that count the bytes](#data-transferred) on ports 4201 to 4209, in front of their [delay proxies](#network-delay).
* Each source and the federation engine run in their own Docker container, limited to one CPU core, with the network of the host.
* Each query is evaluated without the caches of earlier queries, so that it includes its source selection:
  Comunica runs with `--invalidateCache`, and the source selection cache of FedX is cleared before each query.
* Queries time out after 300 seconds in the federation engines.
  The sources have no timeout by default (`SOURCE_QUERY_TIMEOUT`), as Oxigraph keeps a thread for each query until its timeout, also after the query ended.
  With the thousands of queries that a federation engine sends to a source, these threads exhaust the threads of the machine, after which the sources fail.
  Without a timeout, a source keeps evaluating a query until it ends or its client disconnects, also when the federation engine timed out.
* After a query failed or timed out, the FedX endpoint aborts the remaining tasks of FedX by resetting its schedulers, as Comunica does by stopping its worker, so that they do not slow down the next queries.
* The FedX endpoint closes HTTP connections to the sources after 20 seconds without requests, instead of 5 minutes.
  Oxigraph 0.5.13 answers a connection that is idle for 60 seconds with an error response (`Resource temporarily unavailable (os error 11)`), which FedX would read as the response to its next request on that connection, so that most queries failed after one that took longer than a minute.
  The error is reported as invalid SPARQL JSON results, as the status code was already sent, so that sparql-benchmark-runner records it as an error.
* Each query runs in 1 warmup round and 3 measured rounds.
* The federation engines can use up to 16 GB of memory.

The images, CPU cores, memory and timeout are set in [`input_common/container.sh`](../../input_common/container.sh), and can be overridden with environment variables of the same name.

## VoID descriptions

Oxigraph and QLever do not describe their data with [VoID](https://www.w3.org/TR/void/), so `comunica-void` and `comunica-ask-void` generate these descriptions themselves, with SPARQL aggregate queries over each source ([`generate-void.js`](../../input_common/generate-void.js)).
They contain the same statistics as the descriptions of Comunica's own SPARQL endpoint with `--emitVoid`: the number of triples and of distinct subjects and objects, in total and per property, and the number of entities, in total and per class.

* Each description is generated when the federation engine first starts, and kept in `generated/void/` until a source is loaded again.
  Over the full data, this takes a while for the largest sources.
* The descriptions are served from the container of Comunica on port 4500, as Comunica reads its sources over HTTP.
  With a network delay, Comunica reads them through a proxy that counts the bytes on port 4600, and a delay proxy on port 4700, as if they were served by the sources.
  Each refers to the SPARQL endpoint of its source with `sd:endpoint`, which Comunica then queries.
* Comunica reads them at each query, as it runs with `--invalidateCache`, so that their transfer and parsing is part of the execution time.

`comunica-void` sends COUNT queries for the patterns that the descriptions give no estimate for, while `comunica-ask-void` leaves their cardinality unknown, and prunes sources with ASK queries.

FedX does not use VoID descriptions, as it has no cardinality statistics: it selects sources with ASK queries, and orders joins with heuristics.

## Network delay

In most evaluations of LargeRDFBench, the sources and the federation engine run on the same machine or network, so that the network adds well under a millisecond to each request.
Real federations are spread over the internet, where each request takes at least one round trip:
about 20 ms between machines in the same region, 50 ms within a continent, and 100 ms across the Atlantic.
This favors engines that need fewer sequential requests over engines that need less CPU per request.

The combinations with a delay put [Toxiproxy](https://github.com/Shopify/toxiproxy) 2.12.0 between the federation engine and the sources ([`start-delay.sh`](../../input_common/start-delay.sh)),
with a proxy on localhost for each source on ports 4301 to 4309, and one for the VoID descriptions on port 4700.

* Each direction is delayed by half of the round-trip delay, plus or minus a uniform jitter of about 10% of that: 1, 2 and 5 ms for the round-trip delays of 20, 50 and 100 ms.
  The jitter has a fixed seed, but the order of the requests still varies between runs.
* Toxiproxy runs in its own container (`delay`), limited to one CPU core like the others.
* The proxies only accept connections once their delay is set, after which the federation engine starts.
* The federation engine reaches them through proxies that count the [data transferred](#data-transferred).

The delay is a simplification of a real network:

* Opening a connection takes no extra round trip, as the connections to the proxies are local, while TCP and TLS take one to three round trips over the internet.
  Both federation engines keep their connections open between requests, so this mostly affects the first requests of a query.
* The bandwidth is not limited, which favors plans that download large parts of a source.
* Toxiproxy delays each chunk of data, and keeps their order, so that a large response arrives as fast as without delay, only later.
* The jitter of real networks has a long tail, rather than a uniform distribution.

## QLever sources

QLever runs with the same limits as Oxigraph, and with these options:

* Its result cache is disabled (the runtime parameter `disable-caching`), as it would otherwise answer the repeated requests of the warmup and measured rounds,
  and the federation engines send the same source selection and bound queries in each round.
  experiments-centralized keeps the cache, so its times of QLever are not comparable with these.
* It evaluates up to 8 queries at the same time (`-j 8`), as the federation engines send many requests in parallel, while its default is one at a time.
* It has 5 GB of memory for queries (`-m 5G`), as in experiments-centralized.
* Its query timeout is that of the federation engines (`QUERY_TIMEOUT`), unless `SOURCE_QUERY_TIMEOUT` is set, as its default timeout of 30 seconds is too short for some requests over the full data.

Unlike Oxigraph, QLever binds to all network interfaces, as it has no option to bind to localhost only.

QLever changes some literals, which changes the results of some queries:
it stores numbers by their value instead of their lexical form, so that it returns `xsd:integer` literals as `xsd:int`, and `xsd:double` and `xsd:float` literals as `xsd:decimal`,
and literals with the same value and different datatypes become the same literal.
Over the CI sample, this merges 4,422 of the 350,218 triples of DBPedia-Subset, and C7 has 92 instead of 134 results.
Some other queries return the same number of results, but with other datatypes.

The bound joins of FedX send `VALUES` clauses that also contain the variables that are not bound, as `UNDEF`.
QLever evaluates these by joining on all variables of the `VALUES` clause, which reads all triples of the predicate of the pattern, instead of only those of the bound subjects or objects.
Over the CI sample, such a request for 3 subjects takes 37 ms instead of 2 ms without the `UNDEF` variable, which makes FedX much slower over QLever than over Oxigraph.

## Requirements

* Linux, as the containers use the network of the host
* [Docker](https://www.docker.com/)
* `curl`, to set the delay of the proxies
* [Node.js](https://nodejs.org/en/) _(22.19 or higher)_, as required by undici 8, which jbr loads
* About 42 GB of disk space: 2.6 GB for the HDT files, about 30 GB for the Oxigraph stores, and about 7 GB for the QLever indexes, as extrapolated from the size of the stores of the CI sample

## Usage

Install the dependencies:

```bash
$ npm install
```

Download the datasets, queries and expected results:

```bash
$ npm run jbr -- prepare
```

Build the images of the federation engines and QLever, and pull the other images:

```bash
$ npm run build-images
```

Load the datasets into the sources (otherwise, each source is loaded when it first starts during `jbr run`, which is then included in the load time of the first combination):

```bash
$ npm run prepare-sources
```

Run the experiment:

```bash
$ npm run jbr -- run
```

A single combination can be run with `npm run jbr -- run -c <index>`, and a subset of the queries with `-f <regex>`.

Plot the execution times and HTTP requests per query, for the combinations that were run, to `output/plots/` or another directory:

```bash
$ npm run plot -- [output directory]
```

Export the results of the combinations that were run to `output/results.json` or another file, as shown on [comunica.dev](https://comunica.dev/performance/) (see [Results on comunica.dev](#results-on-comunicadev)):

```bash
$ npm run report -- [output file]
```

To check the setup quickly, the experiment can also run over the sample of 4.1 million triples of the CI of Comunica,
over which all queries produce the same results as over the full data.
For this, set `"sample": true` in `jbr-experiment.json.template`, run `npm run generate-combinations`,
and extract [the published sample](https://github.com/comunica/comunica-performance-assets/raw/master/largerdfbench-sample.tar.gz) into the experiment directory before `npm run jbr -- prepare`.
The sources then load its N-Triples files instead of the HDT files.

## Output

Each combination writes to `combinations/combination_<index>/output/`, which is linked from `output/combination_<index>`:

* `query-times.csv`: the aggregated results per query of [sparql-benchmark-runner](https://github.com/comunica/sparql-benchmark-runner.js), with the execution time in milliseconds (`time`), the number of results, errors, the number of HTTP requests that the federation engine sent to the sources (`httpRequests`), and the time at which each result arrived (`timestamps`), of which the first is the time to the first result.
  With a delay, it also has the [data transferred](#data-transferred): the bytes that the federation engine sent and received (`bytesSent` and `bytesReceived`), of which those of the VoID descriptions (`voidBytesSent` and `voidBytesReceived`), as means, minimums, maximums and standard deviations over the measured rounds.
* `query-results-raw.json`: the results of each execution of each query.
* `stats-<container>.csv`: the CPU and memory usage of each container, every 5 seconds.
* `logs/`: the output of each container, and the time to start the sources and the federation engine (`load-time.csv`).

The time and store size of loading each source are in `generated/<source type>/load-times.csv`.

In its default configuration, Comunica stops sending COUNT queries to a source for an hour once one of them failed or took longer than 3 seconds, and prunes that source with ASK queries instead (`countTimeout` and `countAvoidDuration` of the SPARQL source actor).
`combination_0` then measures a mix of both modes.
Comunica logs this in `logs/cli-federator-stderr.txt` as `Not sending COUNT queries over patterns to <source>`.
This happened once for all sources during the warmup round over the CI sample, on a machine with 4 cores, so check that log before comparing the results of `combination_0`.

`npm run plot` ([`plot.js`](plot.js)) writes `plot_time` and `plot_requests` (CSV, TeX and SVG) with the mean execution time and number of HTTP requests of each query per federation engine, on a logarithmic axis,
in a directory per type of sources and delay (such as `oxigraph` and `oxigraph-50ms`).
`plot_time` marks the mean time to the first result with a star.
Queries that failed in any measured round of an engine have no bar for that engine, except for the queries with a LIMIT whose results differed between rounds, as they can.
The SVG files need `tex2svg`, which converts a TeX file to an SVG file, for example with `pdflatex` and `pdf2svg`.
The FedX endpoint sends its first result as soon as FedX produced it, as Comunica does, so that the times to the first result are comparable.
Like Comunica, it disables Nagle's algorithm, as the rest of the response would otherwise wait for the acknowledgement of the first result (about 40 ms on Linux).

## Results on comunica.dev

`npm run report` ([`report.js`](report.js)) writes the results of all combinations that were run to one JSON file, which the federated performance section of https://comunica.dev/performance/ shows:

* A run per type of sources and delay (`runs`), in the order of `SOURCE_LABELS` in [`labels.js`](labels.js), of which the website shows the first by default, each with the federation engines that ran over it, and the results per query: the median time, time to the first result, and number of results of the measured rounds, the mean number of HTTP requests and, with a delay, the mean bytes sent and received, and the expected number of results from the LargeRDFBench results.
* Results with the expected number of results, but with other values than most combinations over the same type of sources, such as other datatypes of literals, are marked with `valuesDiffer`.
  This is not checked for the queries with a LIMIT, as these can return other correct results in each execution,
  and not across types of sources, as QLever changes some literals (see [QLever sources](#qlever-sources)).
* The LargeRDFBench results have 112 results for C7, while it has 134 results over these datasets:
  they state some coordinates both as `xsd:float` and as `xsd:double`, which `DISTINCT` keeps apart, and the 112 results of LargeRDFBench have 92 distinct results without their datatypes, as do the 134.
  `report.js` therefore expects 134 results for C7 over Oxigraph, and 92 over QLever, which merges these literals.
* The size of the data (the sample or the full data, from `generated/manifest.json`), and the images and settings of the experiment.
* The default configuration of Comunica (`defaultEngine`), `comunica-void`, which comes first in the engines of each run, and to which the website compares the other engines (`reference`).
  `comunica` runs the same configuration without VoID descriptions of the sources.

To update the website, copy this file to `public/performance-federated/results.json` in the [website repository](https://github.com/comunica/website),
and keep it with the plots in a directory per run in [`results/`](../../results), such as `results/2026-12/`, as in [experiments-centralized](https://github.com/comunica/experiments-centralized/tree/master/results):

```bash
$ npm run plot -- ../../results/2026-12
$ npm run report -- ../../results/2026-12/results.json
```

## HTTP requests

The number of HTTP requests of a query is the number of requests that the federation engine sent to the sources while evaluating it,
including those for source selection (such as COUNT and ASK queries) and service descriptions.
Comunica reports this number at the end of its SPARQL JSON results, as `"metadata": { "httpRequests": <number> }`,
which sparql-benchmark-runner averages over the measured rounds.
The FedX endpoint counts the requests of its HTTP client, and reports them in the same way.
The queries are sent one by one, so the requests of a query are those between its start and end.

## Data transferred

With a delay, the data transferred of a query is the number of bytes that the federation engine sends to and receives from the sources while it is evaluated,
including HTTP headers, source selection and the VoID descriptions.

* A proxy on localhost for each source on ports 4201 to 4209, and one for the VoID descriptions on port 4600, counts these bytes in front of the delay proxies
  ([`count-bytes.js`](../../input_common/count-bytes.js), started by [`start-count.sh`](../../input_common/start-count.sh)).
  It runs in its own container (`count`) of Node.js, limited to one CPU core like the others.
* It serves the counts as JSON on port 8475, which sparql-benchmark-runner reads before and after each measured execution (`queryRunnerCountersUrl`),
  once they have not changed for a second, so that requests that outlive a query count for it.
* Toxiproxy cannot count them itself, as it only adds the bytes of a connection to its metrics once the connection closes, while the federation engines keep their connections open.
* The extra proxy adds about 0.2 ms to each request, which is 1% of a round trip of 20 ms:
  in a local measurement, a small query to an Oxigraph source over a kept-alive connection took 0.40 instead of 0.18 ms (median of 1,900 requests).
  It does not limit the throughput: a response of 80 MB took 1.96 instead of 1.94 seconds.
* Without a delay, the federation engine connects to the sources directly, so its data transferred is not measured.
  It depends little on the delay: in a local run over the CI sample, the total of each engine differed by at most 6% between no delay and a delay of 100 ms, mostly on C1 and C4, which a LIMIT stops at another point.

## Adding source types or federation engines

1. Add the source type to `sourceTypes` in [`combinations.js`](combinations.js), and how to load and start it in [`load-source.sh`](../../input_common/load-source.sh) and [`start-source.sh`](../../input_common/start-source.sh).
   Or add the federation engine to `federators`, and how to start it in [`start-federator.sh`](../../input_common/start-federator.sh).
2. Run `npm run generate-combinations`.

The combinations without delay come first, by type of sources, followed by those with a delay, by type of sources in `delaySourceTypes`.
Adding a federation engine or type of sources therefore changes the index of later combinations, unless its combinations come last, as for QLever with a delay.

## TODO

* Pin the Comunica image in [`Dockerfile-comunica`](../../input_common/dockerfiles/Dockerfile-comunica) to the release that includes the federation improvements of `next/minor`.
  It is now the `next` image of `next/minor` at commit `1b53098072`, which includes them, but is not a release.
* Comunica over the HDT files as another type of sources (`comunica-hdt`), once the HDT optimizations of Comunica are merged, as the performance of federation also depends on the sources.

## Usage if jbr is installed globally

If [jbr is installed globally](https://github.com/rubensworks/jbr.js/tree/master/packages/jbr#installation),
the experiment can be prepared and run with `jbr prepare` and `jbr run`.
