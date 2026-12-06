// Generates jbr-combinations.json, with a combination for each federation engine over each type of sources.
// Run `npm run generate-combinations` after changing this file.
const fs = require('node:fs');

const datasets = [ 'ChEBI', 'DBPedia-Subset', 'DrugBank', 'GeoNames', 'Jamendo', 'KEGG', 'LMDB', 'NYT', 'SWDFood' ];
const datasetPort = index => 4001 + index;

// The types of sources, as in input/start-source.sh.
// New types are appended, so that the combinations of the existing types keep their index.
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
// TODO: Comunica with cardinalities from VoID descriptions, once the sources expose them.
const federators = [ 'comunica', 'comunica-ask', 'fedx' ];

const combinations = [];
for (const [ sourceType, { endpoint, endpointExternal }] of Object.entries(sourceTypes)) {
  for (const federator of federators) {
    const id = `urn:jbr:largerdfbench:combination_${combinations.length}`;
    const output = `combinations/combination_${combinations.length}/output`;
    const sources = datasets.map((dataset, index) => ({
      '@id': `${id}:hookSparqlEndpointSources_${dataset}`,
      '@type': 'HookCli',
      entrypoint: [ 'bash', 'input/start-source.sh', sourceType, dataset, String(datasetPort(index)), output ],
      logName: dataset,
    }));
    const federation = {
      '@id': `${id}:hookSparqlEndpoint`,
      '@type': 'HookCli',
      entrypoint: [
        'bash',
        'input/start-federator.sh',
        federator,
        '3001',
        output,
        ...datasets.map((_, index) => endpoint(datasetPort(index))),
      ],
      logName: 'federator',
    };
    combinations.push({
      name: `${federator}-${sourceType}`,
      hookSparqlEndpoint: JSON.stringify(federation),
      hookSparqlEndpointSources: JSON.stringify(sources),
      sourceUrlsExternal: JSON.stringify(datasets.map((_, index) => endpointExternal(datasetPort(index)))),
    });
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
