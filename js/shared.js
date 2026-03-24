/**
 * shared.js — Shared helpers for RockYou Explorer
 */

window.RY = (function () {
  'use strict';

  var $ = function (sel) { return document.querySelector(sel); };
  var $$ = function (sel) { return document.querySelectorAll(sel); };

  function formatNum(n) {
    if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return n.toLocaleString();
    return String(n);
  }

  function escapeHtml(s) {
    var div = document.createElement('div');
    div.textContent = s;
    return div.innerHTML;
  }

  function animateCount(el, target, duration) {
    var startTime = null;
    var formatted = formatNum(target);
    function step(ts) {
      if (!startTime) startTime = ts;
      var progress = Math.min((ts - startTime) / duration, 1);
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

  return {
    $: $,
    $$: $$,
    formatNum: formatNum,
    escapeHtml: escapeHtml,
    animateCount: animateCount,
    manifest: null,
    stats: null
  };
})();
