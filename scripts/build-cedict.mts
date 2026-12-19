import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { buildDictionary } from './cedict.mts';

const [input, output = 'public/dict/cedict.json'] = process.argv.slice(2);
if (!input) {
  console.error('Usage: npm run dict -- <path to cedict_ts.u8> [output]');
  process.exit(1);
}

const dictionary = buildDictionary(readFileSync(input, 'utf8'));
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, JSON.stringify(dictionary));
console.log(`${Object.keys(dictionary).length} words → ${output}`);
