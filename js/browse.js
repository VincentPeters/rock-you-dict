/**
 * browse.js — Browse tab logic for RockYou Explorer
 */

(function () {
  'use strict';

  var $ = RY.$;
  var chunkCache = new Map();
  var ROWS_PER_PAGE = 5000;
  var currentPage = 1;
  var totalPages = 1;

  var browseBody = $('#browse-body');
  var browseLoading = $('#browse-loading');
  var pageInput = $('#page-input');
  var totalPagesEl = $('#total-pages');
  var btnFirst = $('#browse-first');
  var btnPrev = $('#browse-prev');
  var btnNext = $('#browse-next');
  var btnLast = $('#browse-last');
  var jumpRank = $('#jump-rank');
  var jumpBtn = $('#jump-btn');

  function setup() {
    if (!RY.manifest) return;
    totalPages = Math.ceil(RY.manifest.totalLines / ROWS_PER_PAGE);
    totalPagesEl.textContent = totalPages.toLocaleString();
    pageInput.max = totalPages;
  }

  async function loadChunk(chunkIndex) {
    if (chunkCache.has(chunkIndex)) return chunkCache.get(chunkIndex);
    var id = String(chunkIndex).padStart(4, '0');
    var resp = await fetch('data/chunks/' + id + '.txt');
    if (!resp.ok) throw new Error('Failed to load chunk ' + id);
    var text = await resp.text();
    var lines = text.split('\n');
    if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
    chunkCache.set(chunkIndex, lines);
    return lines;
  }

  async function goToPage(page) {
    if (!RY.manifest) return;
    page = Math.max(1, Math.min(page, totalPages));
    currentPage = page;
    pageInput.value = page;
    updateBrowseButtons();

    var startRank = (page - 1) * ROWS_PER_PAGE;
    var endRank = Math.min(startRank + ROWS_PER_PAGE, RY.manifest.totalLines);

    var rangeEl = $('#browse-range');
    rangeEl.innerHTML =
      '<span>Ranks ' + (startRank + 1).toLocaleString() + ' – ' + endRank.toLocaleString() + '</span>' +
      '<span class="browse-range-pos">' + Math.round((endRank / RY.manifest.totalLines) * 100) + '% through dataset</span>';

    var progressEl = $('#browse-progress');
    if (progressEl) progressEl.style.width = ((page / totalPages) * 100).toFixed(2) + '%';

    window.scrollTo(0, 0);
    browseLoading.classList.remove('hidden');
    browseBody.innerHTML = '';

    var chunkSize = RY.manifest.chunkSize;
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

      var filtered = lines.filter(function (l) {
        return l.rank > startRank && l.rank <= endRank;
      });

      var fragment = document.createDocumentFragment();
      filtered.forEach(function (entry) {
        var div = document.createElement('div');
        div.className = 'browse-item';
        div.innerHTML =
          '<span class="browse-rank">' + entry.rank.toLocaleString() + '</span>' +
          '<span class="browse-pw">' + RY.escapeHtml(entry.password) + '</span>';
        fragment.appendChild(div);
      });
      browseBody.appendChild(fragment);
    } catch (err) {
      browseBody.innerHTML = '<div class="browse-item" style="color:var(--accent);grid-column:1/-1;padding:1rem">Error: ' + RY.escapeHtml(err.message) + '</div>';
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

  document.addEventListener('keydown', function (e) {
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

  // Expose goToPage for tab switching
  RY.goToPage = goToPage;

  document.addEventListener('ry:ready', setup);
})();
