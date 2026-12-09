// Rewrite the N-Triples that hdt2rdf writes for an HDT file as valid N-Triples, from stdin to stdout.
// hdt2rdf writes the terms as stored in the HDT file, and some of LargeRDFBench are not valid N-Triples,
// such as the literal "@Seven\"@en"@Seven"@en in DBPedia-Subset, which Oxigraph and QLever reject.
// A literal is taken to end at the last quote of its triple, and its value is escaped where needed.
// A datatype IRI without a scheme, as in "^^\"@en"^^<@e>, is taken to be part of the value.
// Other forbidden characters in IRIs are percent-encoded, and in blank node labels replaced by their code point.
// Valid lines are written unchanged. The repaired triples are counted on stderr, with examples.
// Usage: node repair-ntriples.js < in.nt > out.nt
const { StringDecoder } = require('node:string_decoder');
const { Transform } = require('node:stream');

const IRI = String.raw`<[a-zA-Z][a-zA-Z0-9+.\-]*:(?:[^\x00-\x20<>"{}|^\x60\\]|\\u[0-9A-Fa-f]{4}|\\U[0-9A-Fa-f]{8})*>`;
const BLANK = String.raw`_:[A-Za-z0-9_](?:[A-Za-z0-9_.\-]*[A-Za-z0-9_\-])?`;
const STRING = String.raw`"(?:[^"\\\n\r]|\\[tbnrf"'\\]|\\u[0-9A-Fa-f]{4}|\\U[0-9A-Fa-f]{8})*"`;
const LANGUAGE = String.raw`@[a-zA-Z]+(?:-[a-zA-Z0-9]+)*`;
const VALID_LINE = new RegExp(String.raw`^(?:${IRI}|${BLANK}) ${IRI} (?:${IRI}|${BLANK}|${STRING}(?:${LANGUAGE}|\^\^${IRI})?) \.$`, 'u');
const VALID_LANGUAGE = new RegExp(`^${LANGUAGE}$`, 'u');
const VALID_BLANK_CHAR = /[\p{L}\p{N}_\-.\u00B7\u0300-\u036F\u203F\u2040]/u;

const repairs = new Map();
let triples = 0;

function count(kind, before, after) {
  const repair = repairs.get(kind) ?? { count: 0, examples: [] };
  repair.count++;
  if (repair.examples.length < 3) {
    repair.examples.push(`${before}\n    -> ${after}`);
  }
  repairs.set(kind, repair);
}

// Keeps \u and \U escapes, which N-Triples allows in IRIs
function repairIri(iri) {
  return `<${iri.replaceAll(/\\(?:u[0-9A-Fa-f]{4}|U[0-9A-Fa-f]{8})|[\x00-\x20<>"{}|^\x60\\]/gu,
    match => match.length > 1 ? match : `%${match.codePointAt(0).toString(16).toUpperCase().padStart(2, '0')}`)}>`;
}

function repairBlank(label) {
  let repaired = '';
  for (const char of label) {
    repaired += VALID_BLANK_CHAR.test(char) ? char : `x${char.codePointAt(0).toString(16)}x`;
  }
  // The first character may not be a hyphen or dot, and the last not a dot
  return `_:${/^[\-.]/u.test(repaired) ? 'x' : ''}${repaired}${repaired.endsWith('.') ? 'x' : ''}`;
}

function escapeString(value) {
  let escaped = '';
  for (let i = 0; i < value.length; i++) {
    const char = value[i];
    if (char === '\\') {
      const escape = /^\\(?:[tbnrf"'\\]|u[0-9A-Fa-f]{4}|U[0-9A-Fa-f]{8})/u.exec(value.slice(i, i + 10));
      if (escape) {
        escaped += escape[0];
        i += escape[0].length - 1;
      } else {
        escaped += '\\\\';
      }
    } else if (char === '"') {
      escaped += '\\"';
    } else if (char === '\n') {
      escaped += '\\n';
    } else if (char === '\r') {
      escaped += '\\r';
    } else {
      escaped += char;
    }
  }
  return `"${escaped}"`;
}

// The term at the start of the text, and the rest of the text after it
function splitTerm(text) {
  if (text.startsWith('<')) {
    const end = text.indexOf('>');
    return [ repairIri(text.slice(1, end)), text.slice(end + 1).trimStart() ];
  }
  const end = text.indexOf(' ');
  return [ repairBlank(text.slice(2, end)), text.slice(end + 1).trimStart() ];
}

function repairObject(object) {
  if (object.startsWith('<')) {
    return repairIri(object.slice(1, object.lastIndexOf('>')));
  }
  if (object.startsWith('_:')) {
    return repairBlank(object.slice(2));
  }
  const last = object.lastIndexOf('"');
  const suffix = object.slice(last + 1);
  if (last > 0 && VALID_LANGUAGE.test(suffix)) {
    return `${escapeString(object.slice(1, last))}${suffix}`;
  }
  if (last > 0 && /^\^\^<[a-zA-Z][a-zA-Z0-9+.\-]*:[^>]*>$/u.test(suffix)) {
    return `${escapeString(object.slice(1, last))}^^${repairIri(suffix.slice(3, -1))}`;
  }
  if (last > 0 && suffix === '') {
    return escapeString(object.slice(1, last));
  }
  // Without a valid end, the rest of the triple is the value
  return escapeString(object.slice(1));
}

function repairLine(line) {
  triples++;
  if (VALID_LINE.test(line)) {
    return line;
  }
  const [ subject, rest ] = splitTerm(line);
  const [ predicate, objectText ] = splitTerm(rest);
  const object = repairObject(objectText.replace(/\s*\.$/u, ''));
  const repaired = `${subject} ${predicate} ${object} .`;
  count(line.includes('\n') ? 'line break in a literal' : 'invalid term', line, repaired);
  return repaired;
}

// Decodes characters that are split over chunks
const decoder = new StringDecoder('utf8');
let buffer = '';
// The lines of a triple whose literal contains a line break, until the line that ends the triple
let pending = '';

function processLines(text, transform) {
  let output = '';
  for (const line of text.split('\n')) {
    const joined = pending ? `${pending}\n${line}` : line;
    if (joined.trim() === '') {
      continue;
    }
    if (!/ \.$/u.test(joined)) {
      pending = joined;
      continue;
    }
    pending = '';
    output += `${repairLine(joined)}\n`;
  }
  transform.push(output);
}

process.stdin.pipe(new Transform({
  transform(chunk, encoding, callback) {
    buffer += decoder.write(chunk);
    const end = buffer.lastIndexOf('\n');
    if (end >= 0) {
      processLines(buffer.slice(0, end), this);
      buffer = buffer.slice(end + 1);
    }
    callback();
  },
  flush(callback) {
    processLines(buffer + decoder.end(), this);
    if (pending) {
      this.push(`${repairLine(pending)}\n`);
    }
    let summary = `Repaired ${[ ...repairs.values() ].reduce((sum, repair) => sum + repair.count, 0)} of ${triples} triples`;
    for (const [ kind, repair ] of repairs) {
      summary += `\n  ${repair.count} with ${kind}, such as\n  ${repair.examples.join('\n  ')}`;
    }
    process.stderr.write(`${summary}\n`);
    callback();
  },
})).pipe(process.stdout);
// The loader closed its input. Its exit status tells whether it failed: if it stopped early,
// hdt2rdf fails as this no longer reads its output.
process.stdout.on('error', (error) => {
  if (error.code !== 'EPIPE') {
    throw error;
  }
  process.stderr.write(`Stopped after ${triples} triples, as the loader closed its input\n`);
  process.exit(0);
});
