// Local trial: node tests/serve.mjs, then open http://localhost:8123
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { makeGoogle } from './fake-google.mjs';
const g = makeGoogle(); g.props.APP_KEY = 'local-test-key';
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', bin: 'application/octet-stream', webmanifest: 'application/manifest+json' };
createServer(async (q, r) => {
  const path = new URL(q.url, 'http://x').pathname;
  if (q.method === 'POST') { let b = ''; for await (const c of q) b += c; r.setHeader('Content-Type', 'application/json'); r.end(g.post(b)); return; }
  if (path === '/dump') { r.end(JSON.stringify({ log: g.tabs['Workout log'].slice(7, 18), sessions: g.tabs.Sessions.slice(9, 12) })); return; }
  const name = path === '/' ? 'index.html' : path.slice(1);
  if (!/^[\w-]+\.\w+$/.test(name)) { r.statusCode = 404; r.end(); return; }
  try { const f = await readFile(new URL('../' + name, import.meta.url)); r.setHeader('Content-Type', types[name.split('.').pop()] || 'text/plain'); r.setHeader('Cache-Control', 'no-store'); r.end(f); } catch { r.statusCode = 404; r.end(); }
}).listen(8123, '127.0.0.1', () => console.log('http://localhost:8123'));
