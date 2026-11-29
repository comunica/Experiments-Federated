# Comunica Federated Experiments

This repo contains experiments to compare the performance of Comunica when used as a federation engine over multiple SPARQL endpoints.

Please refer to the README within each `experiments/*` directory on how to run these experiments:

* [`experiments/largerdfbench`](experiments/largerdfbench): the full FedBench part of LargeRDFBench, with Comunica (with and without COUNT queries) and FedX as federation engines, over Oxigraph endpoints.

The files that the experiments share, such as the scripts that start the sources and federation engines, and their Dockerfiles, are in [`input_common/`](input_common), which each experiment links as its `input/` directory.

## Measurements

The experiments measure the execution time of each query, and the number of HTTP requests that the federation engine sends to the sources for it.
Each source and the federation engine run in their own Docker container, limited to one CPU core.
Each query is evaluated without the caches of earlier queries, so that every query includes its source selection.
See the README of each experiment for its details.
