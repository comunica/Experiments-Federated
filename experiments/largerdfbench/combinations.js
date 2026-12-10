// Generates jbr-combinations.json, with a combination for each federation engine over each type of sources,
// and for each federation engine over each type of sources with each network delay.
// Run `npm run generate-combinations` after changing this file.
const fs = require('node:fs');

const datasets = [ 'ChEBI', 'DBPedia-Subset', 'DrugBank', 'GeoNames', 'Jamendo', 'KEGG', 'LMDB', 'NYT', 'SWDFood' ];
const datasetPort = index => 4001 + index;

// The types of sources, as in input/start-source.sh.
const sourceTypes = {
  oxigraph: {
    endpoint: port => `http://localhost:${port}/query`,
    // Only answers once the store is open
    endpointExternal: port => `http://localhost:${port}/query?query=ASK%7B%7D`,
  },
  qlever: {
    endpoint: port => `http://localhost:${port}/`,
    endpointExternal: port => `http://localhost:${port}/?query=ASK%7B%7D`,
  },
  // TODO: 'comunica-hdt', Comunica over the HDT files, once the HDT optimizations of Comunica are merged.
};

// The federation engines, as in input/start-federator.sh.
const federators = [ 'comunica', 'comunica-ask', 'comunica-void', 'comunica-ask-void', 'fedx' ];

// The round-trip delays in ms between the federation engine and the sources (input/start-delay.sh),
// each with a uniform jitter of 10% of the delay of each direction.
const delays = [ 20, 50, 100 ];
// QLever comes after Oxigraph, as it was added later, so that the combinations of earlier runs keep their index.
const delaySourceTypes = [ 'oxigraph', 'qlever' ];
// The delay proxies of the sources, and of the VoID descriptions that the container of Comunica serves on port 4500
const delayPort = index => 4301 + index;
const voidPort = 4500;
const voidDelayPort = 4700;
// The proxies in front of the delay proxies that count the bytes (input/start-count.sh), and the port of their counts
const countPort = index => 4201 + index;
const voidCountPort = 4600;
const countersPort = 8475;

const combinations = [];
function addCombination(name, federator, sourceType, delay) {
  const id = `urn:jbr:largerdfbench:combination_${combinations.length}`;
  const output = `combinations/combination_${combinations.length}/output`;
  const { endpoint, endpointExternal } = sourceTypes[sourceType];
  const sources = datasets.map((dataset, index) => ({
    '@id': `${id}:hookSparqlEndpointSources_${dataset}`,
    '@type': 'HookCli',
    entrypoint: [ 'bash', 'input/start-source.sh', sourceType, dataset, String(datasetPort(index)), output ],
    logName: dataset,
    prepareEntrypoint: [ 'bash', 'input/prepare-hook.sh', 'source', sourceType, dataset ],
  }));
  const sourceUrlsExternal = datasets.map((_, index) => endpointExternal(datasetPort(index)));
  let federatorEndpoints = datasets.map((_, index) => endpoint(datasetPort(index)));
  let voidBase = `http://localhost:${voidPort}/`;
  let countersUrl = null;
  if (delay) {
    sources.push({
      '@id': `${id}:hookSparqlEndpointSources_delay`,
      '@type': 'HookCli',
      entrypoint: [
        'bash',
        'input/start-delay.sh',
        String(delay),
        String(Math.floor(delay / 20)),
        output,
        ...datasets.map((_, index) => `${delayPort(index)}:${datasetPort(index)}`),
        `${voidDelayPort}:${voidPort}`,
      ],
      logName: 'delay',
      prepareEntrypoint: [ 'bash', 'input/prepare-hook.sh', 'delay' ],
    });
    // Available once the delay of the proxies is set
    sourceUrlsExternal.push(endpointExternal(delayPort(0)));
    sources.push({
      '@id': `${id}:hookSparqlEndpointSources_count`,
      '@type': 'HookCli',
      entrypoint: [
        'bash',
        'input/start-count.sh',
        String(countersPort),
        output,
        ...datasets.map((_, index) => `${countPort(index)}:${delayPort(index)}`),
        `${voidCountPort}:${voidDelayPort}:void`,
      ],
      logName: 'count',
      prepareEntrypoint: [ 'bash', 'input/prepare-hook.sh', 'count' ],
    });
    countersUrl = `http://localhost:${countersPort}/`;
    sourceUrlsExternal.push(countersUrl);
    federatorEndpoints = datasets.map((_, index) => endpoint(countPort(index)));
    voidBase = `http://localhost:${voidCountPort}/`;
  }
  const federation = {
    '@id': `${id}:hookSparqlEndpoint`,
    '@type': 'HookCli',
    entrypoint: [ 'bash', 'input/start-federator.sh', federator, '3001', output, voidBase, ...federatorEndpoints ],
    logName: 'federator',
    prepareEntrypoint: [ 'bash', 'input/prepare-hook.sh', 'federator', federator ],
  };
  combinations.push({
    name,
    hookSparqlEndpoint: JSON.stringify(federation),
    hookSparqlEndpointSources: JSON.stringify(sources),
    sourceUrlsExternal: JSON.stringify(sourceUrlsExternal),
    queryRunnerCountersUrl: JSON.stringify(countersUrl),
  });
}

for (const sourceType of Object.keys(sourceTypes)) {
  for (const federator of federators) {
    addCombination(`${federator}-${sourceType}`, federator, sourceType, 0);
  }
}
for (const sourceType of delaySourceTypes) {
  for (const delay of delays) {
    for (const federator of federators) {
      addCombination(`${federator}-${sourceType}-${delay}ms`, federator, sourceType, delay);
    }
  }
}

fs.writeFileSync('jbr-combinations.json', `${JSON.stringify({
  '@context': [
    'https://linkedsoftwaredependencies.org/bundles/npm/jbr/^6.0.0/components/context.jsonld',
  ],
  '@id': 'urn:jbr:largerdfbench-combinations',
  '@type': 'FractionalCombinationProvider',
  commonGenerated: true,
  combinations,
}, null, 2)}\n`);
