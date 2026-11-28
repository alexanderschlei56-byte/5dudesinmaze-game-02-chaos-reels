import { createReadStream, createWriteStream } from 'node:fs';
import { mkdtemp, link, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { resolveSpinWithTrace } from '../math/dist/index.js';
import { parseStakeRoundToPresentation } from '../frontend/src/lib/stakeEvents';
import { encodeStakeBook } from './encode-book.mjs';

const MAX_UINT64 = (1n << 64n) - 1n;
type Settlement = (raw: number) => number;

async function* encodeRows(path: string, settle: Settlement) {
  const input = createReadStream(path, { encoding: 'utf8' });
  const lines = createInterface({ input, crlfDelay: Infinity });
  let previousId = -1;
  let totalWeight = 0n;
  let lineNumber = 0;
  try {
    for await (const line of lines) {
      lineNumber++;
      try {
        const row = JSON.parse(line);
        if (row === null || !Number.isSafeInteger(row.id) || row.id <= previousId ||
            typeof row.seed !== 'string' || !row.seed ||
            typeof row.weight !== 'string' || !/^(0|[1-9]\d*)$/.test(row.weight)) {
          throw new Error('Expected an increasing integer ID, non-empty seed and decimal string weight');
        }
        previousId = row.id;
        totalWeight += BigInt(row.weight);
        if (totalWeight > MAX_UINT64) throw new Error('Sum of weights exceeds uint64');
        const book = encodeStakeBook(row.id, resolveSpinWithTrace(row.seed), settle);
        parseStakeRoundToPresentation({
          roundId: `export:${row.id}`,
          simulationId: row.id,
          mode: 'BASE',
          payoutMultiplier: book.payoutMultiplier,
          events: book.events,
        });
        yield `${JSON.stringify(book).slice(0, -1)},"weight":${row.weight}}\n`;
      } catch (error) {
        throw new Error(`Seed file line ${lineNumber}: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
      }
    }
    if (totalWeight === 0n) throw new Error('Seed file needs positive total weight');
  } finally {
    lines.close();
    input.destroy();
  }
}

const { values } = parseArgs({ options: {
  input: { type: 'string' }, settlement: { type: 'string' }, output: { type: 'string' },
} });
if (!values.input || !values.settlement || !values.output) {
  throw new Error('Use --input SEED_WEIGHTS.jsonl --settlement APPROVED_POLICY.mjs --output BOOKS.jsonl');
}

const { default: settle } = await import(pathToFileURL(resolve(values.settlement)).href);
if (typeof settle !== 'function') throw new Error('The approved settlement module must default-export a function');
const output = resolve(values.output);
const staging = await mkdtemp(join(dirname(output), '.chaos-reels-encoding-'));
try {
  const temporary = join(staging, 'books.jsonl');
  await pipeline(Readable.from(encodeRows(values.input, settle)), createWriteStream(temporary, { flags: 'wx' }));
  await link(temporary, output);
} finally {
  await rm(staging, { recursive: true });
}
