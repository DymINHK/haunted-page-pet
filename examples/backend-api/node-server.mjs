#!/usr/bin/env node
/**
 * Zero-dependency runnable Node.js HTTP server for Haunted Page Pet API mode.
 * Usage: node examples/backend-api/node-server.mjs [--port 8788]
 */

import http from 'node:http';
import { MemoryCounterStore, ServerRateLimiter, handleClickerRequest } from './core.ts';

const portArgIdx = process.argv.indexOf('--port');
const port = portArgIdx !== -1 ? Number(process.argv[portArgIdx + 1]) || 8788 : Number(process.env.PORT) || 8788;

const store = new MemoryCounterStore();
const rateLimiter = new ServerRateLimiter();

const server = http.createServer(async (req, res) => {
  const host = req.headers.host || `127.0.0.1:${port}`;
  const url = `http://${host}${req.url || '/'}`;

  if (req.url !== '/api/fun-clicker') {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Use /api/fun-clicker' }));
    return;
  }

  let bodyBuffer = '';
  for await (const chunk of req) {
    bodyBuffer += chunk;
    if (bodyBuffer.length > 4096) break;
  }

  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (typeof v === 'string') headers.set(k, v);
  }

  const webRequest = new Request(url, {
    method: req.method || 'GET',
    headers,
    body: req.method === 'POST' ? bodyBuffer : undefined,
  });

  const webResponse = await handleClickerRequest(webRequest, {
    store,
    rateLimiter,
    getClientIp: () => req.socket.remoteAddress || 'local',
  });

  const outHeaders = {};
  webResponse.headers.forEach((value, key) => {
    outHeaders[key] = value;
  });
  res.writeHead(webResponse.status, outHeaders);
  res.end(await webResponse.text());
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Haunted Page Pet API server listening at http://127.0.0.1:${port}/api/fun-clicker`);
});
