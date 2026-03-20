import { createReadStream, createWriteStream, promises as fs } from 'fs';
import { createInterface } from 'readline';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const BASE_DIR = join(__dirname, '..');
const ROCKYOU_PATH = join(BASE_DIR, 'rockyou.txt');
const CHUNKS_DIR = join(BASE_DIR, 'data', 'chunks');
const MANIFEST_PATH = join(BASE_DIR, 'data', 'manifest.json');
const STATS_PATH = join(BASE_DIR, 'data', 'stats.json');

const TOTAL_CHUNKS = 500;
const EXPECTED_LINES = 14_344_391;
const CHUNK_SIZE = Math.ceil(EXPECTED_LINES / TOTAL_CHUNKS);

function getCharset(password) {
  const hasLower = /[a-z]/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const hasDigit = /[0-9]/.test(password);
  const hasSpecial = /[^a-zA-Z0-9]/.test(password);
  if (hasSpecial) return 'specialChars';
  if (hasLower && !hasUpper && !hasDigit) return 'lowercaseOnly';
  if (!hasLower && hasUpper && !hasDigit) return 'uppercaseOnly';
  if (!hasLower && !hasUpper && hasDigit) return 'digitsOnly';
  if ((hasLower || hasUpper) && hasDigit) return 'alphanumeric';
  return 'mixed';
}

function padChunkId(n) {
  return String(n).padStart(4, '0');
}

async function main() {
  console.log('Starting rockyou.txt processing...');
  console.log('Chunk size: ~' + CHUNK_SIZE + ' lines per chunk');

  await fs.mkdir(CHUNKS_DIR, { recursive: true });

  let totalLines = 0;
  let totalLength = 0;
  let longestEntry = '';
  let shortestEntry = null;
  const lengthDistribution = {};
  const charsetDistribution = {
    lowercaseOnly: 0, uppercaseOnly: 0, digitsOnly: 0,
    mixed: 0, specialChars: 0, alphanumeric: 0,
  };
  const topPasswords = [];
  const uniqueSet = new Set();
  const chunkMeta = [];

  let currentChunkIndex = 0;
  let currentChunkLineCount = 0;
  let currentChunkStart = 1;
  let currentChunkByteSize = 0;
  let currentWriteStream = null;

  function openNextChunk() {
    const id = padChunkId(currentChunkIndex);
    const path = join(CHUNKS_DIR, id + '.txt');
    currentWriteStream = createWriteStream(path, { encoding: 'utf8' });
    currentChunkLineCount = 0;
    currentChunkByteSize = 0;
  }

  function closeCurrentChunk() {
    return new Promise((resolve) => {
      if (currentWriteStream) {
        currentWriteStream.end(() => resolve());
      } else {
        resolve();
      }
    });
  }

  openNextChunk();

  const rl = createInterface({
    input: createReadStream(ROCKYOU_PATH, { encoding: 'latin1' }),
    crlfDelay: Infinity,
  });

  for await (const rawLine of rl) {
    const line = rawLine.replace(/\0/g, '');
    totalLines++;

    const lineStr = line + '\n';
    const lineBytes = Buffer.byteLength(lineStr, 'utf8');
    currentChunkByteSize += lineBytes;
    currentChunkLineCount++;
    currentWriteStream.write(lineStr);

    const len = line.length;
    totalLength += len;
    lengthDistribution[len] = (lengthDistribution[len] || 0) + 1;
    charsetDistribution[getCharset(line)]++;
    uniqueSet.add(line);

    if (len > longestEntry.length) longestEntry = line;
    if (shortestEntry === null || len < shortestEntry.length) shortestEntry = line;
    if (totalLines <= 200) topPasswords.push({ rank: totalLines, password: line });

    if (totalLines % 1_000_000 === 0) {
      console.log('  Processed ' + totalLines.toLocaleString() + ' lines, chunk ' + currentChunkIndex + '...');
    }

    if (currentChunkLineCount >= CHUNK_SIZE && currentChunkIndex < TOTAL_CHUNKS - 1) {
      chunkMeta.push({
        id: padChunkId(currentChunkIndex),
        lineStart: currentChunkStart,
        lineEnd: totalLines,
        byteSize: currentChunkByteSize,
      });
      await closeCurrentChunk();
      currentChunkIndex++;
      currentChunkStart = totalLines + 1;
      openNextChunk();
    }
  }

  chunkMeta.push({
    id: padChunkId(currentChunkIndex),
    lineStart: currentChunkStart,
    lineEnd: totalLines,
    byteSize: currentChunkByteSize,
  });
  await closeCurrentChunk();

  console.log('\nDone reading. Total lines: ' + totalLines.toLocaleString());
  console.log('Chunks written: ' + chunkMeta.length);
  console.log('Unique entries: ' + uniqueSet.size.toLocaleString());

  const manifest = {
    totalLines,
    chunkCount: chunkMeta.length,
    chunkSize: CHUNK_SIZE,
    chunks: chunkMeta,
  };

  const stats = {
    totalEntries: totalLines,
    uniqueCount: uniqueSet.size,
    lengthDistribution,
    charsetDistribution,
    topPasswords,
    averageLength: Math.round((totalLength / totalLines) * 100) / 100,
    longestEntry,
    shortestEntry: shortestEntry ?? '',
  };

  console.log('\nWriting manifest.json...');
  await fs.writeFile(MANIFEST_PATH, JSON.stringify(manifest, null, 2), 'utf8');
  console.log('Writing stats.json...');
  await fs.writeFile(STATS_PATH, JSON.stringify(stats, null, 2), 'utf8');

  console.log('\nAll done!');
  console.log('  Chunks: ' + chunkMeta.length);
  console.log('  Total: ' + totalLines.toLocaleString() + ', Unique: ' + uniqueSet.size.toLocaleString());
  console.log('  Avg length: ' + stats.averageLength);
  console.log('  Longest: "' + longestEntry.substring(0, 50) + '" (' + longestEntry.length + ' chars)');
  console.log('  Shortest: "' + (shortestEntry || '') + '" (' + (shortestEntry ? shortestEntry.length : 0) + ' chars)');
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
