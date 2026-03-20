/**
 * search-worker.js
 * Web Worker for progressive chunk-by-chunk password search.
 * Communicates via postMessage:
 *   receive: { type: 'search', query, matchType, caseSensitive, chunkCount }
 *   receive: { type: 'stop' }
 *   send:    { type: 'results', results: [{rank, password}], chunkIndex, totalChunks }
 *   send:    { type: 'done', totalFound, chunksSearched }
 *   send:    { type: 'error', message }
 */

const MAX_RESULTS = 500;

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

async function runSearch({ query, matchType, caseSensitive, chunkCount }) {
  let totalFound = 0;
  let chunksSearched = 0;

  const searchQuery = caseSensitive ? query : query.toLowerCase();

  for (let i = 0; i < chunkCount; i++) {
    if (stopped) break;

    const id = String(i).padStart(4, '0');
    let text;
    try {
      const resp = await fetch(`../data/chunks/${id}.txt`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      text = await resp.text();
    } catch (err) {
      self.postMessage({ type: 'error', message: `Failed to load chunk ${id}: ${err.message}` });
      continue;
    }

    chunksSearched++;

    // Determine the starting rank for this chunk based on chunk index and chunk size.
    // We don't know exact chunkSize here, so we'll derive rank from line position within file.
    // The manifest tells us lineStart; we pass that info via chunkMeta if available.
    // Fallback: assume 28700 lines per chunk.
    const CHUNK_SIZE = 28700;
    const lineStart = i * CHUNK_SIZE;

    const lines = text.split('\n');
    const matching = [];

    for (let j = 0; j < lines.length; j++) {
      if (stopped) break;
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
        totalFound++;
        if (totalFound >= MAX_RESULTS) {
          stopped = true;
          break;
        }
      }
    }

    if (matching.length > 0) {
      self.postMessage({
        type: 'results',
        results: matching,
        chunkIndex: i,
        totalChunks: chunkCount
      });
    } else {
      // Still send progress update every 10 chunks
      if (i % 10 === 0) {
        self.postMessage({
          type: 'results',
          results: [],
          chunkIndex: i,
          totalChunks: chunkCount
        });
      }
    }

    if (stopped) break;
  }

  self.postMessage({ type: 'done', totalFound, chunksSearched });
}
