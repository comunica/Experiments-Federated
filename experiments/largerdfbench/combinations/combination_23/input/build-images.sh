#!/usr/bin/env bash
# Build the images of the federation engines and QLever, and pull the other images.
# jbr prepare does this as well, for the images of the combinations.
set -euo pipefail
source "$(dirname "$0")/container.sh"

build_image comunica "$COMUNICA_IMAGE"
build_image fedx "$FEDX_IMAGE"
build_image qlever "$QLEVER_IMAGE"
docker pull "$OXIGRAPH_IMAGE"
docker pull "$HDT_IMAGE"
docker pull "$TOXIPROXY_IMAGE"
docker pull "$NODE_IMAGE"
