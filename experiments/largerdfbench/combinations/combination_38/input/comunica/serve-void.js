// Serves the VoID descriptions of start-federator.sh over HTTP, as Comunica reads its sources over HTTP.
// Usage: node serve-void.js <directory> <port>
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const [ directory, port ] = process.argv.slice(2);
http.createServer((request, response) => {
  // Only the files in the directory itself
  const file = path.join(directory, path.basename(new URL(request.url, 'http://localhost').pathname));
  fs.readFile(file, (error, body) => {
    if (error) {
      response.writeHead(404).end();
    } else {
      response.writeHead(200, { 'content-type': 'text/turtle' }).end(request.method === 'HEAD' ? undefined : body);
    }
  });
}).listen(Number(port), '127.0.0.1');
