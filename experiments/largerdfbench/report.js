// Exports the results of all combinations that were run to one JSON file, as shown on https://comunica.dev/performance/.
// Usage: npm run report -- [output file], by default output/results.json
const fs = require('node:fs');
const path = require('node:path');

const { LABELS, SOURCE_LABELS, parseName } = require('./labels.js');

const outputFile = process.argv[2] ?? 'output/results.json';
const { combinations } = JSON.parse(fs.readFileSync('jbr-combinations.json', 'utf8'));
const experiment = JSON.parse(fs.readFileSync('jbr-experiment.json.template', 'utf8')
  .replaceAll(/%FACTOR-\w+%/gu, 'null'));

// Semicolon-separated values, of which some are quoted.
function parseCsv(text) {
  const rows = [];
  for (const line of text.split('\n').filter(Boolean)) {
    const fields = [];
    let field = '';
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (quoted) {
        if (char === '"' && line[i + 1] === '"') {
          field += '"';
          i++;
        } else if (char === '"') {
          quoted = false;
        } else {
          field += char;
        }
      } else if (char === '"') {
        quoted = true;
      } else if (char === ';') {
        fields.push(field);
        field = '';
      } else {
        field += char;
      }
    }
    fields.push(field);
    rows.push(fields);
  }
  const [ header, ...values ] = rows;
  return values.map(row => Object.fromEntries(header.map((key, i) => [ key, row[i] ])));
}

function median(values) {
  if (values.length === 0) {
    return null;
  }
  const sorted = [ ...values ].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

const round = value => value === null ? null : Math.round(value * 10) / 10;

// The numbers of results over each type of sources of the queries whose LargeRDFBench results (112 for C7) were
// obtained over other copies of the data. C7 returns coordinates that the datasets state both as xsd:float and as
// xsd:double, which DISTINCT keeps apart, unless the sources merge literals with the same value, as QLever does.
const CORRECTIONS = { C7: { oxigraph: 134, qlever: 92 } };

// The expected number of results of each query, from the results that jbr downloaded,
// and the queries whose results can differ between correct executions, as they have a LIMIT (C9 orders on values with ties)
const expected = {};
const limited = new Set();
for (const query of experiment.queries) {
  const file = `generated/results/${query}.srj`;
  if (fs.existsSync(file)) {
    expected[query] = JSON.parse(fs.readFileSync(file, 'utf8')).results.bindings.length;
  }
  const text = fs.existsSync(`generated/queries/${query}.sparql`) ? fs.readFileSync(`generated/queries/${query}.sparql`, 'utf8') : '';
  if (/\bLIMIT\b/iu.test(text)) {
    limited.add(query);
  }
}

// The results of a query in a combination, with the median over its executions.
function toTemplate(row, sources) {
  const times = row.times.split(' ').filter(Boolean).map(Number);
  const succeeded = times.filter(Number.isFinite);
  const firsts = JSON.parse(row.timestampsAll || '[]').filter(stamps => stamps.length > 0).map(stamps => stamps[0]);
  // Means over the executions, of the bytes only measured with a delay (input/count-bytes.js)
  const mean = key => row[key] === undefined || row[key] === '' ? null : Math.round(Number(row[key]));
  const template = {
    time: round(median(succeeded)),
    min: succeeded.length > 0 ? Math.min(...succeeded) : null,
    max: succeeded.length > 0 ? Math.max(...succeeded) : null,
    executions: times.length,
    failed: times.length - succeeded.length,
    first: round(median(firsts)),
    requests: row.httpRequests === undefined || row.httpRequests === '' ? null : round(Number(row.httpRequests)),
    bytesSent: mean('bytesSent'),
    bytesReceived: mean('bytesReceived'),
    results: succeeded.length > 0 ? Number(row.resultsMin) : null,
    expected: CORRECTIONS[row.name]?.[sources] ?? expected[row.name] ?? null,
  };
  const voidBytes = (mean('voidBytesSent') ?? 0) + (mean('voidBytesReceived') ?? 0);
  if (voidBytes > 0) {
    template.voidBytes = voidBytes;
  }
  if (succeeded.length > 0 && row.resultsMin !== row.resultsMax) {
    template.resultsVary = true;
  }
  if (template.failed > 0) {
    template.error = row.errorDescription;
  }
  template.hash = limited.has(row.name) ? null : row.hash;
  return template;
}

const runs = new Map();
for (const [ index, { name }] of combinations.entries()) {
  const file = `combinations/combination_${index}/output/query-times.csv`;
  if (!fs.existsSync(file)) {
    continue;
  }
  const { engine, sources, delay } = parseName(name);
  const key = `${sources}|${delay}`;
  if (!runs.has(key)) {
    runs.set(key, { sources, sourcesLabel: SOURCE_LABELS[sources] ?? sources, delay, engines: []});
  }
  const templates = {};
  for (const row of parseCsv(fs.readFileSync(file, 'utf8'))) {
    templates[row.name] = toTemplate(row, sources);
  }
  runs.get(key).engines.push({ name: engine, label: LABELS[engine] ?? engine, combination: index, templates });
}

// Results with the expected number of results, but with another hash than most engines over the same type of sources,
// differ in their values, such as the datatypes of literals.
// Not across types of sources, as these can return other values themselves, such as QLever for numeric literals.
const hashes = {};
for (const run of runs.values()) {
  for (const engine of run.engines) {
    for (const [ query, template ] of Object.entries(engine.templates)) {
      if (template.hash && template.results === template.expected) {
        const key = `${run.sources}|${query}`;
        hashes[key] ??= {};
        hashes[key][template.hash] = (hashes[key][template.hash] ?? 0) + 1;
      }
    }
  }
}
for (const run of runs.values()) {
  for (const engine of run.engines) {
    for (const [ query, template ] of Object.entries(engine.templates)) {
      const counts = Object.entries(hashes[`${run.sources}|${query}`] ?? {}).sort((a, b) => b[1] - a[1]);
      if (template.hash && template.results === template.expected && counts.length > 1 && template.hash !== counts[0][0]) {
        template.valuesDiffer = true;
      }
      delete template.hash;
    }
  }
}

// The versions of the images and settings, as in input/container.sh and the Dockerfiles
const read = file => fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
const container = read('input/container.sh');
const setting = key => new RegExp(`^${key}=\\$\\{${key}:-(.*)\\}$`, 'mu').exec(container)?.[1] ?? null;
const manifest = fs.existsSync('generated/manifest.json') ?
  JSON.parse(fs.readFileSync('generated/manifest.json', 'utf8')) :
  undefined;
const sourceOrder = Object.keys(SOURCE_LABELS);
// The default configuration of Comunica over VoID descriptions of the sources, to which the website compares the others
const defaultEngine = 'comunica-void';
const results = {
  version: 1,
  generatedAt: new Date().toISOString(),
  experiment: 'LargeRDFBench',
  reference: defaultEngine,
  defaultEngine,
  dataset: {
    sample: manifest?.sample ?? false,
    sources: experiment.datasets.length,
    triples: manifest?.sample ?
      manifest.sampleTriples :
      Object.values(manifest?.datasets ?? {}).reduce((sum, dataset) => sum + (dataset.triples ?? 0), 0) || null,
    queries: experiment.queries.length,
  },
  setup: {
    comunicaImage: /^FROM (\S+)/mu.exec(read('input/dockerfiles/Dockerfile-comunica'))?.[1] ?? null,
    rdf4j: /<rdf4j\.version>([^<]+)</u.exec(read('input/fedx/pom.xml'))?.[1] ?? null,
    oxigraphImage: setting('OXIGRAPH_IMAGE'),
    qlever: /QLever (\S+)/u.exec(read('input/dockerfiles/Dockerfile-qlever'))?.[1] ?? null,
    toxiproxyImage: setting('TOXIPROXY_IMAGE'),
    cpus: Number(setting('CPUS')),
    queryTimeout: Number(setting('QUERY_TIMEOUT')),
    replication: experiment.queryRunnerReplication,
    warmupRounds: experiment.queryRunnerWarmupRounds,
    aggregate: 'median',
    // Appended to the description of a metric on the website
    metricNotes: {
      requests: 'The numbers of HTTP requests are means.',
      bytes: 'The data transferred is a mean, and is only measured with a delay.',
    },
  },
  runs: [ ...runs.values() ].sort((a, b) =>
    (sourceOrder.indexOf(a.sources) - sourceOrder.indexOf(b.sources)) || a.delay - b.delay),
};
// The default configuration comes first, followed by the others in the order of the combinations.
for (const run of results.runs) {
  run.engines.sort((a, b) => Number(b.name === defaultEngine) - Number(a.name === defaultEngine) || a.combination - b.combination);
}

fs.mkdirSync(path.dirname(outputFile), { recursive: true });
fs.writeFileSync(outputFile, `${JSON.stringify(results, null, 2)}\n`);
console.log(`Wrote ${results.runs.length} runs of ${results.runs.reduce((sum, run) => sum + run.engines.length, 0)} combinations to ${outputFile}`);
