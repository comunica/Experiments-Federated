#!/usr/bin/env bash
# Prepare a hook of the experiments during jbr prepare, so that it can start without downloading or building anything.
# Each step is skipped if it was already done, as jbr prepare runs this for each combination.
# Usage: prepare-hook.sh source <source type> <dataset>
#        prepare-hook.sh federator <federation engine>
#        prepare-hook.sh delay
#        prepare-hook.sh count
set -euo pipefail
source "$(dirname "$0")/container.sh"

hook=$1
case "$hook" in
  source)
    type=$2
    dataset=$3
    case "$type" in
      oxigraph) pull_image "$OXIGRAPH_IMAGE" ;;
      qlever) build_image qlever "$QLEVER_IMAGE" ;;
    esac
    bash "$(dirname "$0")/load-source.sh" "$type" "$dataset"
    ;;
  federator)
    case "$2" in
      comunica*) build_image comunica "$COMUNICA_IMAGE" ;;
      fedx) build_image fedx "$FEDX_IMAGE" ;;
      *)
        echo "Unknown federation engine: $2" >&2
        exit 1
        ;;
    esac
    ;;
  delay) pull_image "$TOXIPROXY_IMAGE" ;;
  count) pull_image "$NODE_IMAGE" ;;
  *)
    echo "Unknown hook: $hook" >&2
    exit 1
    ;;
esac
