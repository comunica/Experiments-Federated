#!/usr/bin/env bash
# Build the images of the federation engines and QLever, and pull the other images.
set -euo pipefail
source "$(dirname "$0")/container.sh"
cd "$(dirname "$0")"

docker build -t "$COMUNICA_IMAGE" -f dockerfiles/Dockerfile-comunica .
docker build -t "$FEDX_IMAGE" -f dockerfiles/Dockerfile-fedx .
docker build -t "$QLEVER_IMAGE" -f dockerfiles/Dockerfile-qlever .
docker pull "$OXIGRAPH_IMAGE"
docker pull "$HDT_IMAGE"
docker pull "$TOXIPROXY_IMAGE"
