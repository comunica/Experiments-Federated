// Proxies on localhost that count the bytes between the federation engine and the sources,
// and serve the counts as JSON for sparql-benchmark-runner (its countersUrl):
// bytesSent and bytesReceived by the federation engine over all proxies,
// and voidBytesSent and voidBytesReceived over the proxies marked void.
// Usage: node count-bytes.js <counters port> <listen port>:<upstream port>[:void]...
const http = require('node:http');
const net = require('node:net');

const [ countersPort, ...mappings ] = process.argv.slice(2);
const counters = { bytesSent: 0, bytesReceived: 0, voidBytesSent: 0, voidBytesReceived: 0 };

function count(socket, direction, isVoid) {
  socket.on('data', (chunk) => {
    counters[`bytes${direction}`] += chunk.length;
    if (isVoid) {
      counters[`voidBytes${direction}`] += chunk.length;
    }
  });
}

for (const mapping of mappings) {
  const [ listenPort, upstreamPort, kind ] = mapping.split(':');
  const isVoid = kind === 'void';
  // Without Nagle's algorithm, as Toxiproxy, so that small writes are not held back
  net.createServer({ noDelay: true }, (client) => {
    const upstream = net.connect({ host: '127.0.0.1', port: Number(upstreamPort), noDelay: true });
    count(client, 'Sent', isVoid);
    count(upstream, 'Received', isVoid);
    client.pipe(upstream);
    upstream.pipe(client);
    // A connection that one side closes or breaks is closed on the other side
    client.on('error', () => upstream.destroy());
    upstream.on('error', () => client.destroy());
    client.on('close', () => upstream.destroy());
    upstream.on('close', () => client.destroy());
  }).listen(Number(listenPort), '127.0.0.1');
}

http.createServer((request, response) => {
  response.writeHead(200, { 'content-type': 'application/json' });
  response.end(JSON.stringify(counters));
}).listen(Number(countersPort), '127.0.0.1', () => console.log(`Counting the bytes of ${mappings.join(' ')}, served on port ${countersPort}`));
