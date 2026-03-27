/**
 * strength.js — Password strength tester for RockYou Explorer
 * Uses zxcvbn (Dropbox) for intelligent password strength estimation.
 * Integrates RockYou dataset lookup via search worker.
 * 100% client-side — passwords never leave the browser.
 */

(function () {
  'use strict';

  var $ = RY.$;

  var input = $('#strength-input');
  var toggleBtn = $('#strength-toggle-vis');
  var meterSegments = RY.$$('.strength-meter-segment');
  var scoreLabel = $('#strength-score-label');
  var resultsPanel = $('#strength-results');
  var crackThrottled = $('#crack-throttled');
  var crackUnthrottled = $('#crack-unthrottled');
  var crackBcrypt = $('#crack-bcrypt');
  var crackMd5 = $('#crack-md5');
  var feedbackEl = $('#strength-feedback');
  var charAnalysis = $('#char-analysis');
  var rockyouStatus = $('#rockyou-status');
  var rockyouLookup = $('#rockyou-lookup');

  var LABELS = ['Very Weak', 'Weak', 'Fair', 'Strong', 'Very Strong'];
  var SCORE_CLASSES = ['score-0', 'score-1', 'score-2', 'score-3', 'score-4'];

  // RockYou search state
  var lookupWorker = null;
  var lookupTimer = null;
  var LOOKUP_DEBOUNCE = 300;

  function evaluate(password) {
    if (!password) {
      reset();
      return;
    }

    if (typeof zxcvbn === 'undefined') {
      scoreLabel.textContent = 'zxcvbn not loaded';
      return;
    }

    var result = zxcvbn(password);
    var score = result.score;

    // Update meter segments
    meterSegments.forEach(function (seg, i) {
      seg.className = 'strength-meter-segment';
      if (i <= score) {
        seg.classList.add('filled', SCORE_CLASSES[score]);
      }
    });

    // Score label
    scoreLabel.textContent = LABELS[score];
    scoreLabel.className = 'strength-score-label ' + SCORE_CLASSES[score];

    // Show results
    resultsPanel.classList.remove('hidden');

    // Crack times
    var ct = result.crack_times_display;
    crackThrottled.textContent = ct.online_throttling_100_per_hour;
    crackUnthrottled.textContent = ct.online_no_throttling_10_per_second;
    crackBcrypt.textContent = ct.offline_slow_hashing_1e4_per_second;
    crackMd5.textContent = ct.offline_fast_hashing_1e10_per_second;

    // Feedback
    var fb = result.feedback;
    var feedbackHtml = '';
    if (fb.warning) {
      feedbackHtml += '<div class="strength-warning">' + RY.escapeHtml(fb.warning) + '</div>';
    }
    if (fb.suggestions.length > 0) {
      feedbackHtml += '<ul class="strength-suggestions">';
      fb.suggestions.forEach(function (s) {
        feedbackHtml += '<li>' + RY.escapeHtml(s) + '</li>';
      });
      feedbackHtml += '</ul>';
    }
    if (!fb.warning && fb.suggestions.length === 0 && score >= 3) {
      feedbackHtml = '<div class="strength-ok">No issues found.</div>';
    }
    feedbackEl.innerHTML = feedbackHtml;

    // Character composition (neutral breakdown, no pass/fail)
    var len = password.length;
    var lowerCount = (password.match(/[a-z]/g) || []).length;
    var upperCount = (password.match(/[A-Z]/g) || []).length;
    var digitCount = (password.match(/[0-9]/g) || []).length;
    var specialCount = (password.match(/[^a-zA-Z0-9]/g) || []).length;

    charAnalysis.innerHTML =
      '<span class="char-badge"><strong>' + len + '</strong> characters</span>' +
      (lowerCount ? '<span class="char-badge"><strong>' + lowerCount + '</strong> lowercase</span>' : '') +
      (upperCount ? '<span class="char-badge"><strong>' + upperCount + '</strong> uppercase</span>' : '') +
      (digitCount ? '<span class="char-badge"><strong>' + digitCount + '</strong> digits</span>' : '') +
      (specialCount ? '<span class="char-badge"><strong>' + specialCount + '</strong> symbols</span>' : '');

    // Trigger debounced RockYou lookup
    scheduleRockyouLookup(password);
  }

  // ── RockYou Dataset Lookup ───────────────────────────────

  function scheduleRockyouLookup(password) {
    if (lookupTimer) clearTimeout(lookupTimer);

    rockyouStatus.textContent = 'Searching\u2026';
    rockyouStatus.className = 'rockyou-lookup-status searching';
    rockyouLookup.innerHTML = '';
    rockyouLookup.appendChild(rockyouStatus);

    lookupTimer = setTimeout(function () {
      runRockyouLookup(password);
    }, LOOKUP_DEBOUNCE);
  }

  function runRockyouLookup(password) {
    if (!RY.manifest) {
      rockyouStatus.textContent = 'Dataset not loaded';
      rockyouStatus.className = 'rockyou-lookup-status';
      return;
    }

    // Kill previous worker
    if (lookupWorker) {
      lookupWorker.postMessage({ type: 'stop' });
      lookupWorker.terminate();
    }

    lookupWorker = new Worker('js/search-worker.js');

    var exactMatches = [];
    var containsCount = 0;

    lookupWorker.onmessage = function (e) {
      var msg = e.data;
      if (msg.type === 'results' && msg.results.length > 0) {
        msg.results.forEach(function (r) {
          containsCount++;
          if (r.password === password) {
            exactMatches.push(r);
          }
        });
        // Update progress
        var pct = Math.round(((msg.chunkIndex + 1) / msg.totalChunks) * 100);
        rockyouStatus.textContent = 'Searching\u2026 ' + pct + '%';
      } else if (msg.type === 'done') {
        renderLookupResult(exactMatches, containsCount, password);
        lookupWorker = null;
      }
    };

    lookupWorker.postMessage({
      type: 'search',
      query: password,
      matchType: 'contains',
      caseSensitive: true,
      chunkCount: RY.manifest.chunkCount
    });
  }

  function renderLookupResult(exactMatches, containsCount, password) {
    rockyouLookup.innerHTML = '';

    if (exactMatches.length > 0) {
      // Exact match found — show rank
      var match = exactMatches[0];
      var html = '<div class="rockyou-result found">' +
        '<div class="rockyou-result-icon">\u2716</div>' +
        '<div class="rockyou-result-body">' +
          '<div class="rockyou-result-title">Found in RockYou dataset</div>' +
          '<div class="rockyou-result-detail">Exact match at rank <strong>#' +
            match.rank.toLocaleString() + '</strong> out of 14.3M passwords</div>';
      if (containsCount > 1) {
        html += '<div class="rockyou-result-extra">' +
          (containsCount - 1) + ' other password' + (containsCount - 1 !== 1 ? 's' : '') +
          ' also contain this text</div>';
      }
      html += '</div></div>';
      rockyouLookup.innerHTML = html;
    } else if (containsCount > 0) {
      // No exact match, but appears as substring
      rockyouLookup.innerHTML =
        '<div class="rockyou-result partial">' +
          '<div class="rockyou-result-icon">\u26A0</div>' +
          '<div class="rockyou-result-body">' +
            '<div class="rockyou-result-title">Not an exact match</div>' +
            '<div class="rockyou-result-detail">But <strong>' + containsCount.toLocaleString() +
              '</strong> password' + (containsCount !== 1 ? 's' : '') +
              ' in the dataset contain &ldquo;' + RY.escapeHtml(password) + '&rdquo;</div>' +
          '</div>' +
        '</div>';
    } else {
      // Not found at all
      rockyouLookup.innerHTML =
        '<div class="rockyou-result clear">' +
          '<div class="rockyou-result-icon">\u2714</div>' +
          '<div class="rockyou-result-body">' +
            '<div class="rockyou-result-title">Not found in RockYou dataset</div>' +
            '<div class="rockyou-result-detail">This password does not appear among the 14.3M entries</div>' +
          '</div>' +
        '</div>';
    }
  }

  function reset() {
    meterSegments.forEach(function (seg) {
      seg.className = 'strength-meter-segment';
    });
    scoreLabel.textContent = '';
    scoreLabel.className = 'strength-score-label';
    feedbackEl.innerHTML = '';
    resultsPanel.classList.add('hidden');

    // Cancel any pending lookup
    if (lookupTimer) clearTimeout(lookupTimer);
    if (lookupWorker) {
      lookupWorker.postMessage({ type: 'stop' });
      lookupWorker.terminate();
      lookupWorker = null;
    }
  }

  // Real-time evaluation on input
  input.addEventListener('input', function () {
    evaluate(input.value);
  });

  // Show/hide password
  toggleBtn.addEventListener('click', function () {
    var isPassword = input.type === 'password';
    input.type = isPassword ? 'text' : 'password';
    toggleBtn.textContent = isPassword ? 'HIDE' : 'SHOW';
  });
})();
