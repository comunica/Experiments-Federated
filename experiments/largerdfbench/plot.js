// Plots the execution time and HTTP requests per query with psbr, for the combinations without delay,
// and for those of each delay, each labeled with its name. Combinations that were not run are left out.
// Usage: npm run plot
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const { combinations } = require('./jbr-combinations.json');

const groups = {};
for (const [ index, { name }] of combinations.entries()) {
  const output = `combinations/combination_${index}/output`;
  if (fs.existsSync(`${output}/query-times.csv`)) {
    const group = /-(\d+ms)$/u.exec(name)?.[1] ?? 'no-delay';
    (groups[group] ??= []).push({ output, name });
  }
}

for (const [ group, members ] of Object.entries(groups)) {
  for (const [ plot, options ] of [[ 'plot_time', []], [ 'plot_requests', [ '--metric', 'httpRequests' ]]]) {
    execFileSync('psbr', [
      'tex',
      'query',
      ...members.map(({ output }) => output),
      '-n',
      `${plot}_${group}`,
      ...options,
      '--svg',
      '--logY',
      '-c',
      'Paired',
      '--overrideCombinationLabels',
      members.map(({ name }) => name).join(','),
    ], { stdio: 'inherit' });
  }
}
