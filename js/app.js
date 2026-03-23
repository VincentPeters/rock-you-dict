/**
 * app.js — Main application logic for RockYou Dictionary Explorer
 */

(function () {
  'use strict';

  // ── Theme ─────────────────────────────────────────────────
  (function initTheme() {
    var toggle = document.getElementById('theme-toggle');
    var saved = localStorage.getItem('ry-theme');
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    var current = saved || (prefersDark ? 'dark' : 'light');

    function apply(theme) {
      document.documentElement.setAttribute('data-theme', theme);
      toggle.textContent = theme === 'light' ? 'DARK' : 'LIGHT';
    }

    apply(current);

    toggle.addEventListener('click', function () {
      current = current === 'light' ? 'dark' : 'light';
      localStorage.setItem('ry-theme', current);
      apply(current);
    });
  })();

  // ── State ──────────────────────────────────────────────────
  let manifest = null;
  let stats = null;
  let searchWorker = null;
  let isSearching = false;
  const chunkCache = new Map();
  const ROWS_PER_PAGE = 5000;
  let currentPage = 1;
  let totalPages = 1;

  // ── DOM refs ───────────────────────────────────────────────
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  // Tabs
  const tabBtns = $$('.tab-btn');
  const tabPanels = $$('.tab-panel');

  // Stats
  const statsLoading = $('#stats-loading');
  const statsContent = $('#stats-content');

  // Search
  const searchInput = $('#search-input');
  const searchBtn = $('#search-btn');
  const stopBtn = $('#stop-btn');
  const searchStatus = $('#search-status');
  const searchResultsWrapper = $('#search-results-wrapper');
  const searchResultsBody = $('#search-results-body');

  // Browse
  const browseBody = $('#browse-body');
  const browseLoading = $('#browse-loading');
  const pageInput = $('#page-input');
  const totalPagesEl = $('#total-pages');
  const btnFirst = $('#browse-first');
  const btnPrev = $('#browse-prev');
  const btnNext = $('#browse-next');
  const btnLast = $('#browse-last');
  const jumpRank = $('#jump-rank');
  const jumpBtn = $('#jump-btn');

  // ── Helpers ────────────────────────────────────────────────
  function formatNum(n) {
    if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return n.toLocaleString();
    return String(n);
  }

  function escapeHtml(s) {
    const div = document.createElement('div');
    div.textContent = s;
    return div.innerHTML;
  }

  function animateCount(el, target, duration) {
    var start = 0;
    var startTime = null;
    var formatted = formatNum(target);
    function step(ts) {
      if (!startTime) startTime = ts;
      var progress = Math.min((ts - startTime) / duration, 1);
      // ease-out quart
      var ease = 1 - Math.pow(1 - progress, 4);
      var current = Math.floor(ease * target);
      el.textContent = formatNum(current);
      if (progress < 1) {
        requestAnimationFrame(step);
      } else {
        el.textContent = formatted;
      }
    }
    requestAnimationFrame(step);
  }

  // ── Tabs ───────────────────────────────────────────────────
  function switchTab(target) {
    tabBtns.forEach(function (b) { b.classList.remove('active'); });
    tabPanels.forEach(function (p) { p.classList.add('hidden'); });
    var btn = document.querySelector('.tab-btn[data-tab="' + target + '"]');
    if (btn) btn.classList.add('active');
    var panel = $('#tab-' + target);
    if (panel) panel.classList.remove('hidden');

    if (target === 'browse' && browseBody.children.length === 0) {
      goToPage(1);
    }
  }

  tabBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var target = btn.dataset.tab;
      history.pushState(null, '', '#' + target);
      switchTab(target);
    });
  });

  window.addEventListener('hashchange', function () {
    var tab = location.hash.replace('#', '') || 'stats';
    switchTab(tab);
  });

  // Activate tab from URL hash on load
  var initialTab = location.hash.replace('#', '') || 'stats';
  if (initialTab !== 'stats') switchTab(initialTab);

  // ── Load manifest & stats ─────────────────────────────────
  async function init() {
    try {
      const [mRes, sRes] = await Promise.all([
        fetch('data/manifest.json'),
        fetch('data/stats.json')
      ]);
      manifest = await mRes.json();
      stats = await sRes.json();
    } catch (err) {
      statsLoading.innerHTML = '<span style="color:var(--danger)">Failed to load data. Make sure data files are generated.</span>';
      return;
    }

    totalPages = Math.ceil(manifest.totalLines / ROWS_PER_PAGE);
    totalPagesEl.textContent = totalPages.toLocaleString();
    pageInput.max = totalPages;

    renderStats();
  }

  // ── Render stats ───────────────────────────────────────────
  function renderStats() {
    $('#stat-total').textContent = stats.totalEntries.toLocaleString();
    $('#stat-unique').textContent = stats.uniqueCount.toLocaleString();
    $('#stat-avg-len').textContent = stats.averageLength.toFixed(1);
    $('#stat-longest').textContent = stats.longestEntry.length + ' chars';
    animateCount($('#hero-number'), stats.totalEntries, 2000);

    renderLengthChart();
    renderCharsetChart();
    renderTopPasswords();

    statsLoading.classList.add('hidden');
    statsContent.classList.remove('hidden');
  }

  function renderLengthChart() {
    const dist = stats.lengthDistribution;
    // Show lengths 1-20 (covers vast majority)
    const keys = [];
    for (let i = 1; i <= 20; i++) keys.push(String(i));
    const maxVal = Math.max.apply(null, keys.map(function (k) { return dist[k] || 0; }));
    const container = $('#length-chart');
    container.innerHTML = '';

    keys.forEach(function (len) {
      var count = dist[len] || 0;
      var pct = maxVal > 0 ? (count / maxVal) * 100 : 0;
      var row = document.createElement('div');
      row.className = 'bar-row';
      row.innerHTML =
        '<span class="bar-label">' + len + ' chars</span>' +
        '<div class="bar-track"><div class="bar-fill" style="width:' + pct.toFixed(1) + '%"></div></div>' +
        '<span class="bar-count">' + count.toLocaleString() + '</span>';
      container.appendChild(row);
    });
  }

  function renderCharsetChart() {
    var cs = stats.charsetDistribution;
    var entries = [
      { label: 'Lowercase only', value: cs.lowercaseOnly || 0 },
      { label: 'Digits only', value: cs.digitsOnly || 0 },
      { label: 'Alphanumeric', value: cs.alphanumeric || 0 },
      { label: 'Mixed', value: cs.mixed || 0 },
      { label: 'Uppercase only', value: cs.uppercaseOnly || 0 },
      { label: 'Special chars', value: cs.specialChars || 0 }
    ];
    entries.sort(function (a, b) { return b.value - a.value; });
    var maxVal = entries.length > 0 ? entries[0].value : 1;
    var container = $('#charset-chart');
    container.innerHTML = '';

    entries.forEach(function (e) {
      var pct = maxVal > 0 ? (e.value / maxVal) * 100 : 0;
      var row = document.createElement('div');
      row.className = 'bar-row';
      row.innerHTML =
        '<span class="bar-label">' + e.label + '</span>' +
        '<div class="bar-track"><div class="bar-fill" style="width:' + pct.toFixed(1) + '%"></div></div>' +
        '<span class="bar-count">' + e.value.toLocaleString() + '</span>';
      container.appendChild(row);
    });
  }

  function renderTopPasswords() {
    var grid = $('#top-passwords-grid');
    grid.innerHTML = '';
    var top = stats.topPasswords.slice(0, 50);
    var fragment = document.createDocumentFragment();
    top.forEach(function (entry) {
      var div = document.createElement('div');
      div.className = 'top-grid-item';
      div.innerHTML =
        '<span class="top-grid-rank">' + entry.rank + '</span>' +
        '<span class="top-grid-pw">' + escapeHtml(entry.password) + '</span>';
      fragment.appendChild(div);
    });
    grid.appendChild(fragment);
  }

  // ── Search ─────────────────────────────────────────────────
  function startSearch() {
    var query = searchInput.value.trim();
    if (!query || !manifest) return;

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
    searchStatus.textContent = 'Searching... (0 of ' + manifest.chunkCount + ' chunks)';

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
            '<td class="password-text">' + escapeHtml(r.password) + '</td>';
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
      chunkCount: manifest.chunkCount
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

  // ── Browse ─────────────────────────────────────────────────
  async function loadChunk(chunkIndex) {
    if (chunkCache.has(chunkIndex)) return chunkCache.get(chunkIndex);
    var id = String(chunkIndex).padStart(4, '0');
    var resp = await fetch('data/chunks/' + id + '.txt');
    if (!resp.ok) throw new Error('Failed to load chunk ' + id);
    var text = await resp.text();
    var lines = text.split('\n');
    // Remove trailing empty line if present
    if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
    chunkCache.set(chunkIndex, lines);
    return lines;
  }

  async function goToPage(page) {
    if (!manifest) return;
    page = Math.max(1, Math.min(page, totalPages));
    currentPage = page;
    pageInput.value = page;
    updateBrowseButtons();

    // Update range indicator
    var rangeEl = $('#browse-range');
    var startRank = (page - 1) * ROWS_PER_PAGE;
    var endRank = Math.min(startRank + ROWS_PER_PAGE, manifest.totalLines);
    rangeEl.innerHTML =
      '<span>Ranks ' + (startRank + 1).toLocaleString() + ' – ' + endRank.toLocaleString() + '</span>' +
      '<span class="browse-range-pos">' + Math.round((endRank / manifest.totalLines) * 100) + '% through dataset</span>';

    // Update progress bar
    var progressEl = $('#browse-progress');
    if (progressEl) progressEl.style.width = ((page / totalPages) * 100).toFixed(2) + '%';

    // Scroll to top
    window.scrollTo(0, 0);

    browseLoading.classList.remove('hidden');
    browseBody.innerHTML = '';

    var chunkSize = manifest.chunkSize;
    var chunkSize = manifest.chunkSize;

    // Determine which chunks we need
    var firstChunk = Math.floor(startRank / chunkSize);
    var lastChunk = Math.floor((endRank - 1) / chunkSize);

    try {
      var lines = [];
      for (var ci = firstChunk; ci <= lastChunk; ci++) {
        var chunkLines = await loadChunk(ci);
        lines = lines.concat(chunkLines.map(function (line, idx) {
          return { rank: ci * chunkSize + idx + 1, password: line };
        }));
      }

      // Slice to the exact range
      var filtered = lines.filter(function (l) {
        return l.rank > startRank && l.rank <= endRank;
      });

      var fragment = document.createDocumentFragment();
      filtered.forEach(function (entry) {
        var div = document.createElement('div');
        div.className = 'browse-item';
        div.innerHTML =
          '<span class="browse-rank">' + entry.rank.toLocaleString() + '</span>' +
          '<span class="browse-pw">' + escapeHtml(entry.password) + '</span>';
        fragment.appendChild(div);
      });
      browseBody.appendChild(fragment);
    } catch (err) {
      browseBody.innerHTML = '<div class="browse-item" style="color:var(--accent);grid-column:1/-1;padding:1rem">Error: ' + escapeHtml(err.message) + '</div>';
    }

    browseLoading.classList.add('hidden');
  }

  function updateBrowseButtons() {
    btnFirst.disabled = currentPage <= 1;
    btnPrev.disabled = currentPage <= 1;
    btnNext.disabled = currentPage >= totalPages;
    btnLast.disabled = currentPage >= totalPages;
  }

  btnFirst.addEventListener('click', function () { goToPage(1); });
  btnPrev.addEventListener('click', function () { goToPage(currentPage - 1); });
  btnNext.addEventListener('click', function () { goToPage(currentPage + 1); });
  btnLast.addEventListener('click', function () { goToPage(totalPages); });

  pageInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
      var p = parseInt(pageInput.value, 10);
      if (!isNaN(p)) goToPage(p);
    }
  });

  pageInput.addEventListener('change', function () {
    var p = parseInt(pageInput.value, 10);
    if (!isNaN(p)) goToPage(p);
  });

  jumpBtn.addEventListener('click', function () {
    var rank = parseInt(jumpRank.value, 10);
    if (!isNaN(rank) && rank >= 1) {
      var page = Math.ceil(rank / ROWS_PER_PAGE);
      goToPage(page);
    }
  });

  jumpRank.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') jumpBtn.click();
  });

  // Keyboard navigation for browse
  document.addEventListener('keydown', function (e) {
    // Only when browse tab is active and no input is focused
    var active = document.activeElement;
    if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) return;
    var browsePanel = $('#tab-browse');
    if (browsePanel.classList.contains('hidden')) return;

    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      goToPage(currentPage + 1);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      goToPage(currentPage - 1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      goToPage(1);
    } else if (e.key === 'End') {
      e.preventDefault();
      goToPage(totalPages);
    }
  });

  // ── Init ───────────────────────────────────────────────────
  init();

})();
