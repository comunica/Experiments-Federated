// The names of the engines and sources in the combinations, as shown in the report and the plots.
const LABELS = {
  comunica: 'Comunica (COUNT)',
  'comunica-ask': 'Comunica (ASK)',
  'comunica-void': 'Comunica (COUNT + VoID)',
  'comunica-ask-void': 'Comunica (ASK + VoID)',
  fedx: 'FedX',
};
// In the order of the website, which shows the first type of sources by default.
const SOURCE_LABELS = { qlever: 'QLever', oxigraph: 'Oxigraph' };

// The engine, type of sources and delay in ms of a combination, from its name, such as comunica-ask-oxigraph-20ms.
function parseName(name) {
  const [ , engine, sources, delay ] = /^(.+)-([^-]+)-(\d+)ms$/u.exec(name) ?? /^(.+)-([^-]+)$/u.exec(name);
  return { engine, sources, delay: Number(delay ?? 0) };
}

module.exports = { LABELS, SOURCE_LABELS, parseName };
