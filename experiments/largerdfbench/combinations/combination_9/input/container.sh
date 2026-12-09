# Shared settings and functions to run the containers of the experiments.
# Each setting can be overridden with an environment variable of the same name.

# Images of the sources
OXIGRAPH_IMAGE=${OXIGRAPH_IMAGE:-ghcr.io/oxigraph/oxigraph:0.5.13}
# QLever, built by prepare-hook.sh
QLEVER_IMAGE=${QLEVER_IMAGE:-experiments-federated/qlever}
# hdt2rdf, to load the HDT datasets into the sources
HDT_IMAGE=${HDT_IMAGE:-rfdhdt/hdt-cpp:latest}
# Toxiproxy, to delay the traffic to the sources (start-delay.sh)
TOXIPROXY_IMAGE=${TOXIPROXY_IMAGE:-ghcr.io/shopify/toxiproxy:2.12.0}
# Node.js, to count the bytes to the sources (start-count.sh)
NODE_IMAGE=${NODE_IMAGE:-node:24.11.1-alpine}

# Images of the federation engines, built by prepare-hook.sh
COMUNICA_IMAGE=${COMUNICA_IMAGE:-experiments-federated/comunica}
FEDX_IMAGE=${FEDX_IMAGE:-experiments-federated/fedx}

# CPU cores of each container, both for the sources and the federation engine
CPUS=${CPUS:-1}
# Memory of the federation engines
FEDERATOR_MEMORY_MB=${FEDERATOR_MEMORY_MB:-16384}
# Query timeout of the federation engines, in seconds
QUERY_TIMEOUT=${QUERY_TIMEOUT:-300}
# Query timeout of the sources, in seconds, or empty for none.
# None by default, as Oxigraph keeps a thread for each query until its timeout, also after the query ended,
# so that the many queries of a federation engine can exhaust the threads of the machine.
# QLever always has a timeout, which is QUERY_TIMEOUT if this is empty.
SOURCE_QUERY_TIMEOUT=${SOURCE_QUERY_TIMEOUT:-}

# Build an image from input_common/dockerfiles/Dockerfile-<name>, unless it was already built from the same files.
# The files are its Dockerfile and the directory of the same name, if any, which it copies from.
# Usage: build_image <name> <image>
build_image() {
  local name=$1 image=$2 dir hash
  dir=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)
  hash=$(cd "$dir" && { cat "dockerfiles/Dockerfile-$name"; [ ! -d "$name" ] || find "$name" -type f | sort | xargs cat; } \
    | sha256sum | cut -d ' ' -f 1)
  if [ "$(docker image inspect -f '{{index .Config.Labels "experiments-federated.hash"}}' "$image" 2> /dev/null)" = "$hash" ]; then
    return
  fi
  docker build -t "$image" --label "experiments-federated.hash=$hash" -f "$dir/dockerfiles/Dockerfile-$name" "$dir"
}

# Pull an image, unless it is already present.
# Usage: pull_image <image>
pull_image() {
  docker image inspect "$1" > /dev/null 2>&1 || docker pull "$1"
}

# Record the CPU and memory usage of a container every 5 seconds.
# Usage: record_stats <container name> <CSV file>
record_stats() {
  local name=$1 file=$2 line
  echo 'timestamp,cpu_percentage,memory' > "$file"
  while sleep 5; do
    line=$(docker stats --no-stream --format '{{.CPUPerc}},{{.MemUsage}}' "$name" 2> /dev/null) || continue
    echo "$(date +%s),${line%% /*}" >> "$file"
  done
}

# Run a container in the foreground until it stops or this script is stopped, and record its stats.
# The container uses the network of the host, so that the sources and the federation engine reach each other on localhost.
# Usage: run_container <container name> <output directory> <docker run options...> <image> <arguments...>
run_container() {
  local name=$1 output=$2
  shift 2
  # A container of an interrupted run would occupy the port
  docker rm -f "$name" > /dev/null 2>&1 || true
  mkdir -p "$output"
  record_stats "$name" "$output/stats-$name.csv" &
  local stats_pid=$!
  # jbr stops hooks with SIGTERM, and with SIGKILL after 3 seconds, so the container is removed right away
  trap 'kill "$stats_pid" 2> /dev/null; docker rm -f "'"$name"'" > /dev/null 2>&1; exit 0' TERM INT
  docker run --rm --init --name "$name" --network host --cpus "$CPUS" "$@" &
  local container_pid=$!
  local status=0
  wait "$container_pid" || status=$?
  kill "$stats_pid" 2> /dev/null
  return "$status"
}
