// Gives the app a new version when its files change: node tools/stamp.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const at = f => new URL('../' + f, import.meta.url);
export function version() {
  const files = readFileSync(at('sw.js'), 'utf8').match(/FILES = \[(.*?)\]/s)[1].match(/'[^']+'/g).map(f => f.slice(1, -1)).filter(f => f !== './');
  const h = createHash('sha256'); for (const f of files) h.update(f).update(readFileSync(at(f)));
  return 'gym-' + h.digest('hex').slice(0, 10);
}
export const stamped = () => readFileSync(at('sw.js'), 'utf8').match(/CACHE = '([^']+)'/)[1];
if (import.meta.filename === process.argv[1]) {
  writeFileSync(at('sw.js'), readFileSync(at('sw.js'), 'utf8').replace(/CACHE = '[^']+'/, `CACHE = '${version()}'`)); console.log(stamped());
}
