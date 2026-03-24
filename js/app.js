/**
 * app.js — Core init for RockYou Explorer
 * Theme, tab routing, data loading. Modules handle tab-specific logic.
 */

(function () {
  'use strict';

  var $ = RY.$;
  var $$ = RY.$$;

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

  // ── Tabs ──────────────────────────────────────────────────
  var tabBtns = $$('.tab-btn');
  var tabPanels = $$('.tab-panel');

  function switchTab(target) {
    tabBtns.forEach(function (b) { b.classList.remove('active'); });
    tabPanels.forEach(function (p) { p.classList.add('hidden'); });
    var btn = document.querySelector('.tab-btn[data-tab="' + target + '"]');
    if (btn) btn.classList.add('active');
    var panel = $('#tab-' + target);
    if (panel) panel.classList.remove('hidden');

    if (target === 'browse' && $('#browse-body').children.length === 0 && RY.goToPage) {
      RY.goToPage(1);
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

  var initialTab = location.hash.replace('#', '') || 'stats';
  if (initialTab !== 'stats') switchTab(initialTab);

  // ── Load manifest & stats ─────────────────────────────────
  async function init() {
    try {
      var responses = await Promise.all([
        fetch('data/manifest.json'),
        fetch('data/stats.json')
      ]);
      RY.manifest = await responses[0].json();
      RY.stats = await responses[1].json();
    } catch (err) {
      var el = $('#stats-loading');
      if (el) el.innerHTML = '<span style="color:var(--danger)">Failed to load data. Make sure data files are generated.</span>';
      return;
    }

    document.dispatchEvent(new Event('ry:ready'));
  }

  init();
})();
