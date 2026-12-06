# LargeRDFBench Experiment

This experiment compares federation engines on the full FedBench part of [LargeRDFBench](https://github.com/dice-group/LargeRDFBench):
9 datasets with 165 million triples, each behind its own SPARQL endpoint, and the 23 queries S1 to S14 and C1 to C9.
It was created with [jbr](https://github.com/rubensworks/jbr.js) and its [LargeRDFBench experiment](https://github.com/rubensworks/jbr.js/tree/master/packages/experiment-largerdfbench),
which downloads the datasets (as HDT files), queries and expected results from the [LargeRDFBench Interoperable Edition](https://zenodo.org/records/22140177).

## Combinations

| Combination | Name | Federation engine | Sources |
|---|---|---|---|
| `combination_0` | `comunica-oxigraph` | Comunica with its default configuration: cardinalities from COUNT queries, which fall back to ASK queries for sources that do not answer them in time | Oxigraph |
| `combination_1` | `comunica-ask-oxigraph` | Comunica without COUNT queries, which prunes sources with ASK queries ([`config-ask.json`](../../input_common/comunica/config-ask.json)) | Oxigraph |
| `combination_2` | `fedx-oxigraph` | [FedX](https://rdf4j.org/documentation/programming/federation/) of RDF4J 6.1.0 with its default configuration, behind [a minimal SPARQL endpoint](../../input_common/fedx/src/main/java/experiments/FedxEndpoint.java) | Oxigraph |
| `combination_3` | `comunica-qlever` | Comunica with its default configuration | QLever |
| `combination_4` | `comunica-ask-qlever` | Comunica without COUNT queries | QLever |
| `combination_5` | `fedx-qlever` | FedX | QLever |

The combinations are generated from [`combinations.js`](combinations.js), as a combination for each federation engine over each type of sources.

## Setup

* Each dataset is served by its own endpoint, on ports 4001 to 4009:
  * [Oxigraph](https://github.com/oxigraph/oxigraph) 0.5.13 in read-only mode.
    Its store in `generated/oxigraph/<dataset>/` is loaded once, by streaming the triples of the HDT file through `hdt2rdf` of [hdt-cpp](https://github.com/rdfhdt/hdt-cpp) into the bulk loader of Oxigraph.
  * Or [QLever](https://github.com/ad-freiburg/qlever) 0.7.0, from [its package repository](https://packages.qlever.dev) ([`Dockerfile-qlever`](../../input_common/dockerfiles/Dockerfile-qlever)).
    Its index in `generated/qlever/<dataset>/` is built once in the same way, with the settings of [experiments-centralized](https://github.com/comunica/experiments-centralized).
    See [QLever sources](#qlever-sources) for how it is configured.

  All combinations with the same type of sources use the same stores.
* The federation engine is a SPARQL endpoint on port 3001 over the 9 endpoints.
* Each source and the federation engine run in their own Docker container, limited to one CPU core, with the network of the host.
* Each query is evaluated without the caches of earlier queries, so that it includes its source selection:
  Comunica runs with `--invalidateCache`, and the source selection cache of FedX is cleared before each query.
* Queries time out after 300 seconds in the federation engines.
  The sources have no timeout by default (`SOURCE_QUERY_TIMEOUT`), as Oxigraph keeps a thread for each query until its timeout, also after the query ended.
  With the thousands of queries that a federation engine sends to a source, these threads exhaust the threads of the machine, after which the sources fail.
  Without a timeout, a source keeps evaluating a query until it ends or its client disconnects, also when the federation engine timed out.
* After a query failed or timed out, the FedX endpoint aborts the remaining tasks of FedX by resetting its schedulers, as Comunica does by stopping its worker, so that they do not slow down the next queries.
  The error is reported as invalid SPARQL JSON results, as the status code was already sent, so that sparql-benchmark-runner records it as an error.
* Each query runs in 1 warmup round and 3 measured rounds.
* The federation engines can use up to 16 GB of memory.

The images, CPU cores, memory and timeout are set in [`input_common/container.sh`](../../input_common/container.sh), and can be overridden with environment variables of the same name.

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
* [Node.js](https://nodejs.org/en/) _(24 or higher)_: on Node.js 22, the queries of sparql-benchmark-runner fail with `invalid content-length header`.
  Its version of fetch-sparql-endpoint sets the `Content-Length` header itself, which the `fetch` of Node.js 22 then sends twice (`7, 7`).
  `undici` 8, which jbr loads through `@comunica/actor-http-fetch`, replaces the dispatcher of the global `fetch` as soon as it is loaded, and rejects this header.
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

Plot the execution times and HTTP requests per query:

```bash
$ npm run plot
```

To check the setup quickly, the experiment can also run over the sample of 4.1 million triples of the CI of Comunica,
over which all queries produce the same results as over the full data.
For this, set `"sample": true` in `jbr-experiment.json.template`, run `npm run generate-combinations`,
and extract [the published sample](https://github.com/comunica/comunica-performance-assets/raw/master/largerdfbench-sample.tar.gz) into the experiment directory before `npm run jbr -- prepare`.
The sources then load its N-Triples files instead of the HDT files.

## Output

Each combination writes to `combinations/combination_<index>/output/`, which is linked from `output/combination_<index>`:

* `query-times.csv`: the aggregated results per query of [sparql-benchmark-runner](https://github.com/comunica/sparql-benchmark-runner.js), with the execution time in milliseconds (`time`), the number of results, errors, and the number of HTTP requests that the federation engine sent to the sources (`httpRequests`).
* `query-results-raw.json`: the results of each execution of each query.
* `stats-<container>.csv`: the CPU and memory usage of each container, every 5 seconds.
* `logs/`: the output of each container, and the time to start the sources and the federation engine (`load-time.csv`).

The time and store size of loading each source are in `generated/<source type>/load-times.csv`.

In its default configuration, Comunica stops sending COUNT queries to a source for an hour once one of them failed or took longer than 3 seconds, and prunes that source with ASK queries instead (`countTimeout` and `countAvoidDuration` of the SPARQL source actor).
`combination_0` then measures a mix of both modes.
Comunica logs this in `logs/cli-federator-stderr.txt` as `Not sending COUNT queries over patterns to <source>`.
This happened once for all sources during the warmup round over the CI sample, on a machine with 4 cores, so check that log before comparing the results of `combination_0`.

`npm run plot` writes `plot_time` and `plot_requests` (CSV, TeX and SVG) with the mean execution time and number of HTTP requests of each query per combination, on a logarithmic axis.

## HTTP requests

The number of HTTP requests of a query is the number of requests that the federation engine sent to the sources while evaluating it,
including those for source selection (such as COUNT and ASK queries) and service descriptions.
Comunica reports this number at the end of its SPARQL JSON results, as `"metadata": { "httpRequests": <number> }`,
which sparql-benchmark-runner averages over the measured rounds.
The FedX endpoint counts the requests of its HTTP client, and reports them in the same way.
The queries are sent one by one, so the requests of a query are those between its start and end.

## Adding source types or federation engines

1. Add the source type to `sourceTypes` in [`combinations.js`](combinations.js), and how to load and start it in [`load-source.sh`](../../input_common/load-source.sh) and [`start-source.sh`](../../input_common/start-source.sh).
   Or add the federation engine to `federators`, and how to start it in [`start-federator.sh`](../../input_common/start-federator.sh).
2. Run `npm run generate-combinations`.
3. Add the label of each new combination to `--overrideCombinationLabels` of the plot scripts in `package.json`.

New source types and federation engines are appended, so that the existing combinations keep their index.

## TODO

* Pin the Comunica image in [`Dockerfile-comunica`](../../input_common/dockerfiles/Dockerfile-comunica) to the release that includes the federation improvements of `next/minor`.
  It is now the `next` image of `next/minor` at commit `2daef6739e`, which includes them, but is not a release.
* Comunica over the HDT files as a second type of sources (`comunica-hdt`), once the HDT optimizations of Comunica are merged, as the performance of federation also depends on the sources.
* Sources that expose VoID descriptions (such as Comunica with `--emitVoid`), with a combination of Comunica that estimates cardinalities from them.

## Usage if jbr is installed globally

If [jbr is installed globally](https://github.com/rubensworks/jbr.js/tree/master/packages/jbr#installation),
the experiment can be prepared and run with `jbr prepare` and `jbr run`.
