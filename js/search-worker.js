/**
 * search-worker.js
 * Web Worker for progressive chunk-by-chunk password search.
 * Fetches chunks in parallel batches for speed.
 */

const MAX_RESULTS = 500;
const BATCH_SIZE = 20;
const CHUNK_SIZE = 28700;

let stopped = false;

self.onmessage = function(e) {
  const msg = e.data;
  if (msg.type === 'stop') {
    stopped = true;
    return;
  }
  if (msg.type === 'search') {
    stopped = false;
    runSearch(msg);
  }
};

async function fetchChunk(index) {
  const id = String(index).padStart(4, '0');
  const resp = await fetch('../data/chunks/' + id + '.txt');
  if (!resp.ok) throw new Error('HTTP ' + resp.status);
  return { index: index, text: await resp.text() };
}

function searchChunk(chunkIndex, text, searchQuery, matchType, caseSensitive) {
  const lineStart = chunkIndex * CHUNK_SIZE;
  const lines = text.split('\n');
  const matching = [];

  for (let j = 0; j < lines.length; j++) {
    const pw = lines[j];
    if (pw === '') continue;

    const candidate = caseSensitive ? pw : pw.toLowerCase();
    let match = false;

    if (matchType === 'contains') {
      match = candidate.includes(searchQuery);
    } else if (matchType === 'starts') {
      match = candidate.startsWith(searchQuery);
    } else if (matchType === 'exact') {
      match = candidate === searchQuery;
    }

    if (match) {
      matching.push({ rank: lineStart + j + 1, password: pw });
    }
  }

  return matching;
}

async function runSearch({ query, matchType, caseSensitive, chunkCount }) {
  let totalFound = 0;
  let chunksSearched = 0;

  const searchQuery = caseSensitive ? query : query.toLowerCase();

  for (let batchStart = 0; batchStart < chunkCount; batchStart += BATCH_SIZE) {
    if (stopped) break;

    var batchEnd = Math.min(batchStart + BATCH_SIZE, chunkCount);
    var indices = [];
    for (var i = batchStart; i < batchEnd; i++) indices.push(i);

    // Fetch all chunks in this batch in parallel
    var results = await Promise.allSettled(indices.map(fetchChunk));

    if (stopped) break;

    // Process results in order
    for (var r = 0; r < results.length; r++) {
      if (stopped) break;

      var result = results[r];
      if (result.status === 'rejected') {
        self.postMessage({ type: 'error', message: 'Failed to load chunk ' + (batchStart + r) + ': ' + result.reason.message });
        continue;
      }

      chunksSearched++;
      var chunk = result.value;
      var matching = searchChunk(chunk.index, chunk.text, searchQuery, matchType, caseSensitive);

      // Cap at MAX_RESULTS
      if (totalFound + matching.length > MAX_RESULTS) {
        matching = matching.slice(0, MAX_RESULTS - totalFound);
        stopped = true;
      }
      totalFound += matching.length;

      if (matching.length > 0) {
        self.postMessage({
          type: 'results',
          results: matching,
          chunkIndex: chunk.index,
          totalChunks: chunkCount
        });
      }
    }

    // Progress update after each batch
    self.postMessage({
      type: 'results',
      results: [],
      chunkIndex: Math.min(batchEnd - 1, chunkCount - 1),
      totalChunks: chunkCount
    });

    if (stopped) break;
  }

  self.postMessage({ type: 'done', totalFound: totalFound, chunksSearched: chunksSearched });
}
