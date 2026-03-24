/**
 * search.js — Search tab logic for RockYou Explorer
 */

(function () {
  'use strict';

  var $ = RY.$;
  var searchWorker = null;
  var isSearching = false;

  var searchInput = $('#search-input');
  var searchBtn = $('#search-btn');
  var stopBtn = $('#stop-btn');
  var searchStatus = $('#search-status');
  var searchResultsWrapper = $('#search-results-wrapper');
  var searchResultsBody = $('#search-results-body');

  function startSearch() {
    var query = searchInput.value.trim();
    if (!query || !RY.manifest) return;

    if (searchWorker) {
      searchWorker.postMessage({ type: 'stop' });
      searchWorker.terminate();
    }

    searchWorker = new Worker('js/search-worker.js');
    isSearching = true;
    searchResultsBody.innerHTML = '';
    searchStatus.classList.remove('hidden');
    searchResultsWrapper.classList.remove('hidden');
    searchBtn.classList.add('hidden');
    stopBtn.classList.remove('hidden');
    searchStatus.textContent = 'Searching... (0 of ' + RY.manifest.chunkCount + ' chunks)';

    var matchType = document.querySelector('input[name="match-type"]:checked').value;
    var caseSensitive = $('#case-sensitive').checked;
    var totalFound = 0;

    searchWorker.onmessage = function (e) {
      var msg = e.data;
      if (msg.type === 'results') {
        msg.results.forEach(function (r) {
          totalFound++;
          var tr = document.createElement('tr');
          tr.innerHTML =
            '<td class="rank-num">' + r.rank.toLocaleString() + '</td>' +
            '<td class="password-text">' + RY.escapeHtml(r.password) + '</td>';
          searchResultsBody.appendChild(tr);
        });
        searchStatus.textContent =
          'Found ' + totalFound + ' match' + (totalFound !== 1 ? 'es' : '') +
          ' (searched ' + (msg.chunkIndex + 1) + ' of ' + msg.totalChunks + ' chunks)';
      } else if (msg.type === 'done') {
        isSearching = false;
        searchBtn.classList.remove('hidden');
        stopBtn.classList.add('hidden');
        searchStatus.textContent =
          'Done — ' + msg.totalFound + ' match' + (msg.totalFound !== 1 ? 'es' : '') +
          ' found (' + msg.chunksSearched + ' chunks searched)';
        if (msg.totalFound >= 500) {
          searchStatus.textContent += ' — showing first 500 results';
        }
      } else if (msg.type === 'error') {
        console.warn('Search worker error:', msg.message);
      }
    };

    searchWorker.postMessage({
      type: 'search',
      query: query,
      matchType: matchType,
      caseSensitive: caseSensitive,
      chunkCount: RY.manifest.chunkCount
    });
  }

  function stopSearch() {
    if (searchWorker) {
      searchWorker.postMessage({ type: 'stop' });
      searchWorker.terminate();
      searchWorker = null;
    }
    isSearching = false;
    searchBtn.classList.remove('hidden');
    stopBtn.classList.add('hidden');
    searchStatus.textContent += ' (stopped)';
  }

  searchBtn.addEventListener('click', startSearch);
  stopBtn.addEventListener('click', stopSearch);
  searchInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') startSearch();
  });
})();
