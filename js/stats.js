/**
 * stats.js — Stats tab rendering for RockYou Explorer
 */

(function () {
  'use strict';

  var $ = RY.$;

  function renderStats() {
    var stats = RY.stats;
    if (!stats) return;

    $('#stat-total').textContent = stats.totalEntries.toLocaleString();
    $('#stat-unique').textContent = stats.uniqueCount.toLocaleString();
    $('#stat-avg-len').textContent = stats.averageLength.toFixed(1);
    $('#stat-longest').textContent = stats.longestEntry.length + ' chars';
    RY.animateCount($('#hero-number'), stats.totalEntries, 2000);

    renderLengthChart();
    renderCharsetChart();
    renderTopPasswords();

    $('#stats-loading').classList.add('hidden');
    $('#stats-content').classList.remove('hidden');
  }

  function renderLengthChart() {
    var dist = RY.stats.lengthDistribution;
    var keys = [];
    for (var i = 1; i <= 20; i++) keys.push(String(i));
    var maxVal = Math.max.apply(null, keys.map(function (k) { return dist[k] || 0; }));
    var container = $('#length-chart');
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
    var cs = RY.stats.charsetDistribution;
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
    var top = RY.stats.topPasswords.slice(0, 50);
    var fragment = document.createDocumentFragment();
    top.forEach(function (entry) {
      var div = document.createElement('div');
      div.className = 'top-grid-item';
      div.innerHTML =
        '<span class="top-grid-rank">' + entry.rank + '</span>' +
        '<span class="top-grid-pw">' + RY.escapeHtml(entry.password) + '</span>';
      fragment.appendChild(div);
    });
    grid.appendChild(fragment);
  }

  document.addEventListener('ry:ready', renderStats);
})();
