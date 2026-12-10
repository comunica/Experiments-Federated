// The names of the engines and sources in the combinations, as shown in the report and the plots.
const LABELS = {
  comunica: 'Comunica (COUNT)',
  'comunica-ask': 'Comunica (ASK)',
  'comunica-void': 'Comunica (COUNT + VoID)',
  'comunica-ask-void': 'Comunica (ASK + VoID)',
  fedx: 'FedX',
};
const SOURCE_LABELS = { oxigraph: 'Oxigraph', qlever: 'QLever' };

// The engine, type of sources and delay in ms of a combination, from its name, such as comunica-ask-oxigraph-20ms.
function parseName(name) {
  const [ , engine, sources, delay ] = /^(.+)-([^-]+)-(\d+)ms$/u.exec(name) ?? /^(.+)-([^-]+)$/u.exec(name);
  return { engine, sources, delay: Number(delay ?? 0) };
}

module.exports = { LABELS, SOURCE_LABELS, parseName };
