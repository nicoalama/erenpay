import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dist = new URL('../dist/', import.meta.url);
for (const name of readdirSync(dist)) {
  if (!name.endsWith('.js') && !name.endsWith('.cjs')) continue;
  const file = join(dist.pathname, name);
  const s = readFileSync(file, 'utf8');
  if (s.startsWith('"use client"') || s.startsWith("'use client'")) continue;
  writeFileSync(file, `"use client";\n${s}`);
}
console.log('postbuild: use client banner applied');
