import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '../dist');
const EXTS = new Set(['.js', '.css', '.html', '.svg', '.json']);

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

if (!fs.existsSync(DIST_DIR)) {
  console.error('dist/ not found — run vite build first');
  process.exit(1);
}

let count = 0;
let savedBrBytes = 0;
for (const file of walk(DIST_DIR)) {
  if (!EXTS.has(path.extname(file))) continue;
  const raw = fs.readFileSync(file);
  if (raw.length < 1024) continue;

  const br = zlib.brotliCompressSync(raw, {
    params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 },
  });
  fs.writeFileSync(`${file}.br`, br);
  savedBrBytes += raw.length - br.length;

  const gz = zlib.gzipSync(raw, { level: 9 });
  fs.writeFileSync(`${file}.gz`, gz);
  count += 1;
}

console.log(`Pre-compressed ${count} frontend assets (.br + .gz) — saved ${Math.round(savedBrBytes / 1024)} KB with Brotli`);
