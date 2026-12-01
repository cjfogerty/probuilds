/* SPA overlay: stale-data chips + Unleashed relabel on Operators (/brands).
   Does not touch intel-D8_bJyKR.js. */
(function () {
  'use strict';

  function isOperatorsPath() {
    var p = (location.pathname || '').replace(/\/+$/, '');
    return /\/brands(?:\.html)?$/.test(p) || /\/operators(?:\.html)?$/.test(p);
  }

  function waitF() {
    if (!window.MIFreshness) return Promise.resolve(null);
    return window.MIFreshness.init();
  }

  function decorateOperators() {
    var F = window.MIFreshness;
    if (!F || !isOperatorsPath()) return;
    var main = document.querySelector('main');
    if (!main) return;

    if (!main.querySelector('#freshnessBanner, .fresh-banner')) {
      var byPlat = { unleashed: [{}] }; // platform-level fallback; sites may not be in this page
      // Pull platform status without site list; enrollment_log / freshness file still apply.
      var need = F.platformsNeedingRefresh(null);
      var html = F.bannerHtml(need, F.platLabel);
      if (html) {
        var wrap = document.createElement('div');
        wrap.innerHTML = html;
        var el = wrap.firstElementChild;
        el.id = 'freshnessBanner';
        el.classList.add('fresh-banner-spa');
        var heading = main.querySelector('h1');
        if (heading && heading.parentElement) {
          heading.parentElement.insertBefore(el, heading.nextSibling && heading.nextSibling.nextSibling
            ? heading.nextSibling.nextSibling : heading.nextSibling);
        } else {
          main.insertBefore(el, main.firstChild);
        }
      }
    }

    var table = main.querySelector('table');
    if (!table) return;
    var heads = Array.prototype.map.call(table.querySelectorAll('thead th'), function (th) {
      return (th.textContent || '').trim();
    });
    var enrolledIdx = heads.findIndex(function (h) { return /^Enrolled/i.test(h); });
    var platformIdx = heads.findIndex(function (h) { return /^Platform/i.test(h); });
    var nameIdx = heads.findIndex(function (h) { return /^Operator/i.test(h); });
    if (enrolledIdx < 0) return;
    var enrolledTh = table.querySelectorAll('thead th')[enrolledIdx];
    if (enrolledTh && enrolledTh.textContent.trim() === 'Enrolled') {
      enrolledTh.textContent = 'Enrolled / reservations';
    }
    table.querySelectorAll('tbody tr').forEach(function (tr) {
      if (tr.getAttribute('data-mi-fresh') === '1') return;
      var cells = tr.children;
      if (!cells || cells.length <= enrolledIdx) return;
      var name = nameIdx >= 0 ? (cells[nameIdx].textContent || '').trim() : '';
      var plat = platformIdx >= 0 ? (cells[platformIdx].textContent || '').trim() : '';
      var platKey = plat.toLowerCase().replace(/\s+/g, '');
      if (platKey === 'unleashed' || /unleashed/i.test(plat)) platKey = 'unleashed';
      var isRes = F.isReservationBrand(name, platKey);
      var td = cells[enrolledIdx];
      var st = F.statusForBrand(name, platKey, null);
      var extra = document.createElement('div');
      extra.className = 'mi-fresh-extra';
      if (isRes) {
        var note = document.createElement('div');
        note.className = 'metric-note';
        note.textContent = 'Weekly class reservations · not unique kids';
        extra.appendChild(note);
      }
      if (st && (st.state === 'stale-red' || st.state === 'stale-amber' || st.state === 'partial' || isRes)) {
        var span = document.createElement('div');
        span.style.marginTop = '4px';
        span.innerHTML = F.chipHtml(st, { compact: true });
        extra.appendChild(span);
      }
      var sparkPts = F.seriesFor('brand', name);
      // brand series is keyed by id; try name too, already did name
      if ((!sparkPts || !sparkPts.length) && name) {
        // try known Unleashed ids later if needed; sparkline optional on this page
      }
      if (sparkPts && sparkPts.length) {
        var spark = document.createElement('div');
        spark.innerHTML = F.sparklineHtml(sparkPts);
        extra.appendChild(spark);
      }
      if (extra.childNodes.length) td.appendChild(extra);
      tr.setAttribute('data-mi-fresh', '1');
    });

    // Detail drawer / panel: relabel Enrolled for Unleashed brands.
    main.querySelectorAll('dt, th, div, span, p, h2, h3, li, dt, [class]').forEach(function (el) {
      if (el.getAttribute && el.getAttribute('data-mi-fresh-kv') === '1') return;
      if (!el.childNodes || el.childNodes.length !== 1 || el.childNodes[0].nodeType !== 3) return;
      if ((el.textContent || '').trim() !== 'Enrolled') return;
      // Heuristic: if the nearby text mentions an Unleashed brand or platform.
      var ctx = (el.parentElement && el.parentElement.textContent) || '';
      var root = el.closest('aside, section, main, div') || main;
      var blob = (root.textContent || '');
      var brandHint = '';
      ['The Little Gym', 'Urban Air', 'Premier Martial Arts', 'Snapology', 'Unleashed'].forEach(function (n) {
        if (blob.indexOf(n) !== -1) brandHint = n;
      });
      if (!F.isReservationBrand(brandHint, brandHint === 'Unleashed' ? 'unleashed' : '') &&
          blob.indexOf('Unleashed') === -1) return;
      el.textContent = 'Weekly class reservations';
      el.setAttribute('data-mi-fresh-kv', '1');
    });
  }

  function boot() {
    waitF().then(function () {
      decorateOperators();
      var obs = new MutationObserver(function () {
        if (isOperatorsPath()) decorateOperators();
      });
      obs.observe(document.body, { childList: true, subtree: true });
      window.addEventListener('popstate', function () { setTimeout(decorateOperators, 50); });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
