// Plots the execution time and HTTP requests per query with psbr, for each type of sources and delay,
// in a directory per setup, such as oxigraph-20ms. Combinations that were not run are left out.
// Usage: npm run plot -- [output directory], by default output/plots
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { combinations } = require('./jbr-combinations.json');
const { LABELS, parseName } = require('./labels.js');

const outputDirectory = path.resolve(process.argv[2] ?? 'output/plots');
const inputs = fs.mkdtempSync(path.join(os.tmpdir(), 'plot-'));

// psbr leaves out failed queries, so the queries with a LIMIT, whose results can differ between executions,
// are not marked as failed for that.
const limited = query => /\bLIMIT\b/iu.test(fs.readFileSync(`generated/queries/${query}.sparql`, 'utf8'));
function unmarkLimited(csv) {
  const [ header, ...lines ] = csv.split('\n');
  const error = header.split(';').indexOf('error');
  return [ header, ...lines.map(line => {
    const fields = line.split(';');
    if (fields[error] === 'true' && fields[error + 1] === 'Result hash inconsistency' && limited(fields[0])) {
      fields[error] = 'false';
      fields[error + 1] = '';
    }
    return fields.join(';');
  }) ].join('\n');
}

const setups = {};
for (const [ index, { name }] of combinations.entries()) {
  const file = `combinations/combination_${index}/output/query-times.csv`;
  if (fs.existsSync(file)) {
    const input = path.join(inputs, `combination_${index}`);
    fs.mkdirSync(input);
    fs.writeFileSync(path.join(input, 'query-times.csv'), unmarkLimited(fs.readFileSync(file, 'utf8')));
    const { engine, sources, delay } = parseName(name);
    (setups[delay ? `${sources}-${delay}ms` : sources] ??= []).push({ input, label: LABELS[engine] ?? engine });
  }
}

for (const [ setup, members ] of Object.entries(setups)) {
  const cwd = path.join(outputDirectory, setup);
  fs.mkdirSync(cwd, { recursive: true });
  for (const [ plot, options ] of [[ 'plot_time', []], [ 'plot_requests', [ '--metric', 'httpRequests' ]]]) {
    execFileSync('psbr', [
      'tex',
      'query',
      ...members.map(({ input }) => input),
      '--cwd',
      cwd,
      '-n',
      plot,
      ...options,
      '--svg',
      '--logY',
      '-c',
      'Paired',
      '--legendPos',
      '1.24,1.0',
      '--overrideCombinationLabels',
      members.map(({ label }) => label).join(','),
    ], { stdio: 'inherit' });
  }
}
fs.rmSync(inputs, { recursive: true });
