/**
 * The provider and the Sentry ingest of `loopback-sentry.ts`, in a worker.
 *
 * Not in the test's own thread: with tracing on, the SDK also traces every
 * request the process SERVES, so an ingest there reports its own deliveries and
 * never stops.
 */
import { Buffer } from 'node:buffer';
import http from 'node:http';
import { parentPort } from 'node:worker_threads';
import { gunzipSync } from 'node:zlib';

const listen = (handler) =>
  new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });

const providerPort = await listen((_request, response) => response.end('ok'));

const ingestPort = await listen((request, response) => {
  const chunks = [];
  request.on('data', (chunk) => chunks.push(chunk));
  request.on('end', () => {
    const body = Buffer.concat(chunks);
    const plain = request.headers['content-encoding'] === 'gzip' ? gunzipSync(body) : body;
    parentPort.postMessage({ envelope: plain.toString('utf8') });
    response.end('{}');
  });
});

parentPort.postMessage({ providerPort, ingestPort });
