// Writes a SPARQL service description with VoID statistics of a SPARQL endpoint, as Comunica's --emitVoid does.
// Usage: node generate-void.js <endpoint URL> <output file>
const fs = require('node:fs');
const http = require('node:http');
const https = require('node:https');

const [ endpoint, output ] = process.argv.slice(2);

// Not with fetch, which fails if the response does not start within 5 minutes,
// while these queries take longer over the full data, as their results come at the end.
function request(query) {
  const body = new URLSearchParams({ query }).toString();
  return new Promise((resolve, reject) => {
    const client = endpoint.startsWith('https:') ? https : http;
    client.request(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        'content-length': Buffer.byteLength(body),
        accept: 'application/sparql-results+json',
      },
    }, (response) => {
      const chunks = [];
      response.on('data', chunk => chunks.push(chunk));
      response.on('end', () => resolve({ status: response.statusCode, text: Buffer.concat(chunks).toString('utf8') }));
      response.on('error', reject);
    }).on('error', reject).end(body);
  });
}

async function select(query) {
  const start = Date.now();
  const { status, text } = await request(query);
  if (status < 200 || status >= 300) {
    throw new Error(`${endpoint} answered ${status} after ${(Date.now() - start) / 1000} s to ${query}: ${text}`);
  }
  console.error(`${endpoint}: ${(Date.now() - start) / 1000} s for ${query}`);
  return JSON.parse(text).results.bindings;
}

const iri = value => `<${value.replace(/[\u0000- <>"{}|^`\\]/gu, c => `\\u${c.codePointAt(0).toString(16).padStart(4, '0')}`)}>`;
const int = value => `"${value}"^^<http://www.w3.org/2001/XMLSchema#integer>`;

(async() => {
  const [ total ] = await select('SELECT (COUNT(*) AS ?triples) (COUNT(DISTINCT ?s) AS ?subjects) (COUNT(DISTINCT ?o) AS ?objects) WHERE { ?s ?p ?o }');
  // Comunica counts the triples with an IRI subject as entities
  const [ entities ] = await select('SELECT (COUNT(*) AS ?entities) WHERE { ?s ?p ?o FILTER(isIRI(?s)) }');
  const properties = await select('SELECT ?p (COUNT(*) AS ?triples) (COUNT(DISTINCT ?s) AS ?subjects) (COUNT(DISTINCT ?o) AS ?objects) WHERE { ?s ?p ?o } GROUP BY ?p');
  const classes = await select('SELECT ?c (COUNT(*) AS ?entities) WHERE { ?s a ?c FILTER(isIRI(?c)) } GROUP BY ?c');

  const lines = [
    '@prefix sd: <http://www.w3.org/ns/sparql-service-description#> .',
    '@prefix void: <http://rdfs.org/ns/void#> .',
    // A blank node, as Comunica only reads the service description of the document itself or of a blank node
    `_:service a sd:Service ; sd:endpoint ${iri(endpoint)} ; sd:defaultDataset _:defaultDataset .`,
    `_:defaultDataset a sd:Dataset , void:Dataset ; void:sparqlEndpoint ${iri(endpoint)} ; sd:defaultGraph _:defaultGraph .`,
    `_:defaultGraph a sd:Graph ; void:triples ${int(total.triples.value)} ; void:entities ${int(entities.entities.value)} ;`,
    `  void:distinctSubjects ${int(total.subjects.value)} ; void:distinctObjects ${int(total.objects.value)} ;`,
    `  void:properties ${int(properties.length)} ; void:classes ${int(classes.length)} .`,
  ];
  for (const [ index, { c, entities: classEntities }] of classes.entries()) {
    lines.push(`_:defaultGraph void:classPartition _:c${index} . _:c${index} a void:ClassPartition ; void:class ${iri(c.value)} ; void:entities ${int(classEntities.value)} .`);
  }
  for (const [ index, { p, triples, subjects, objects }] of properties.entries()) {
    lines.push(`_:defaultGraph void:propertyPartition _:p${index} . _:p${index} a void:PropertyPartition ; void:property ${iri(p.value)} ; void:triples ${int(triples.value)} ; void:distinctSubjects ${int(subjects.value)} ; void:distinctObjects ${int(objects.value)} .`);
  }
  // Renamed once complete, as start-federator.sh only generates missing files
  fs.writeFileSync(`${output}.tmp`, `${lines.join('\n')}\n`);
  fs.renameSync(`${output}.tmp`, output);
  console.log(`${output}: ${total.triples.value} triples, ${properties.length} properties, ${classes.length} classes`);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
