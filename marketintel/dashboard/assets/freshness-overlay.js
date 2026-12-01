/* SPA overlay: freshness banner/chips, Unleashed relabel, blank-not-zero, hide Est.$.
   Does not touch intel-D8_bJyKR.js. Never injects the Hub banner onto the map. */
(function () {
  'use strict';

  function path() {
    return (location.pathname || '').replace(/\/+$/, '');
  }
  function isOperatorsPath() {
    var p = path();
    return /\/brands(?:\.html)?$/.test(p) || /\/operators(?:\.html)?$/.test(p);
  }
  function isMapPath() {
    return /\/map(?:\.html)?$/.test(path());
  }
  function isMarketsPath() {
    return /\/markets(?:\.html)?$/.test(path());
  }
  function isBriefingView() {
    var p = path();
    if (/\/briefing(?:\.html)?$/.test(p)) return true;
    var text = (document.body && document.body.innerText) || '';
    return /FOG-MI-2026|Youth enrichment market intelligence/.test(text);
  }
  function isStaticHub() {
    return !!(document.getElementById('kEnrolled') && document.getElementById('brandCards'));
  }

  function waitF() {
    if (!window.MIFreshness) return Promise.resolve(null);
    return window.MIFreshness.init();
  }

  function isResName(name, plat) {
    var F = window.MIFreshness;
    if (F && F.isReservationBrand) return F.isReservationBrand(name, plat);
    var nk = String(name || '').trim().toLowerCase();
    var pk = String(plat || '').toLowerCase().replace(/\s+/g, '');
    return pk === 'unleashed' ||
      nk === 'the little gym' || nk === 'urban air' ||
      nk === 'premier martial arts' || nk === 'snapology';
  }

  function textLooksReservation(blob) {
    if (!blob) return false;
    if (/Unleashed/i.test(blob)) return true;
    return /The Little Gym|Urban Air|Premier Martial Arts|Snapology/i.test(blob);
  }

  function blankZeroTextNode(el) {
    if (!el || !el.childNodes) return;
    for (var i = 0; i < el.childNodes.length; i++) {
      var n = el.childNodes[i];
      if (n.nodeType === 3 && /^\s*0(\.0+)?\s*$/.test(n.textContent || '')) {
        n.textContent = '—';
      }
    }
  }

  function panelRoot(el) {
    // Prefer the drawer/dialog, never the nearest div (a label row has no brand name).
    return (el && el.closest && el.closest('aside, [role="dialog"], dialog, .leaflet-popup-content, section, article, tr, li'))
      || (el && el.parentElement);
  }

  function isEstLabel(raw) {
    return /^Est\.?\s*(annual|monthly|tuition)\b/i.test(raw || '') ||
      raw === 'Est. annual $' || raw === 'Est. monthly $' || raw === 'Est $/mo' ||
      raw === 'Est. annual tuition' || raw === 'Est. monthly tuition';
  }

  function hideEstRow(el) {
    if (!el) return;
    var row = el.closest && el.closest('tr, .row, [class*="row"]');
    var p = el.parentElement;
    if (!row || row === el) {
      // Operators drawer: <div class="flex justify-between"><dt>Est.…</dt><dd>…</dd></div>
      if (p && p.querySelector && p.querySelector('dt') && p.querySelector('dd')) row = p;
      else row = p;
    }
    if (row && row.style) {
      row.style.display = 'none';
      row.setAttribute('data-mi-hide-est', '1');
    }
    if (el.setAttribute) el.setAttribute('data-mi-hide-est', '1');
  }

  function unhideEstRow(el) {
    if (!el) return;
    var row = (el.closest && el.closest('[data-mi-hide-est="1"]')) || el.parentElement;
    if (row && row.getAttribute && row.getAttribute('data-mi-hide-est') === '1') {
      row.style.display = '';
      row.removeAttribute('data-mi-hide-est');
    }
    if (el.removeAttribute) el.removeAttribute('data-mi-hide-est');
  }

  function hideEstIn(root, force) {
    if (!root) return;
    var nodes = root.querySelectorAll('dt, dd, th, td, div, span, p, li, label');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.getAttribute && el.getAttribute('data-mi-hide-est') === '1') continue;
      if (!el.childNodes || el.childNodes.length !== 1 || el.childNodes[0].nodeType !== 3) continue;
      var raw = (el.textContent || '').trim();
      if (!isEstLabel(raw)) continue;
      var ctx = panelRoot(el);
      var blob = ctx ? (ctx.textContent || '') : '';
      if (!force && !textLooksReservation(blob)) continue;
      hideEstRow(el);
    }
  }

  function decorateDrawerPanel(panel) {
    if (!panel) return;
    var heading = panel.querySelector('h1, h2, h3');
    var name = heading ? (heading.textContent || '').trim() : '';
    var plat = '';
    var dts = panel.querySelectorAll('dt');
    for (var i = 0; i < dts.length; i++) {
      if ((dts[i].textContent || '').trim() === 'Platform') {
        var dd = dts[i].parentElement && dts[i].parentElement.querySelector('dd');
        plat = dd ? (dd.textContent || '').trim() : '';
      }
    }
    var isRes = isResName(name, plat) || textLooksReservation(panel.textContent || '');
    var nodes = panel.querySelectorAll('dt, dd, th, td, span, div, p, label, li');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (!el.childNodes || el.childNodes.length !== 1 || el.childNodes[0].nodeType !== 3) continue;
      var raw = (el.textContent || '').trim();
      if (raw === 'Enrolled' || raw === 'Weekly class reservations') {
        el.textContent = isRes ? 'Weekly class reservations' : 'Enrolled';
      }
      if (isEstLabel(raw)) {
        if (isRes) hideEstRow(el);
        else unhideEstRow(el);
      }
    }
  }

  function decorateDrawers(root) {
    if (!root) return;
    var panels = root.querySelectorAll('aside, [role="dialog"], dialog, .leaflet-popup-content');
    for (var i = 0; i < panels.length; i++) decorateDrawerPanel(panels[i]);
  }

  function relabelEnrolledLeaves(root, force) {
    if (!root) return;
    var nodes = root.querySelectorAll('dt, dd, th, td, div, span, p, h2, h3, h4, li, label, button');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.getAttribute && el.getAttribute('data-mi-fresh-kv') === '1') continue;
      if (!el.childNodes || el.childNodes.length !== 1 || el.childNodes[0].nodeType !== 3) continue;
      var raw = (el.textContent || '').trim();
      if (raw !== 'Enrolled' && raw !== 'Enrolled students') continue;
      if (raw === 'Enrolled students') continue;
      var ctx = panelRoot(el);
      var blob = ctx ? (ctx.textContent || '') : '';
      if (!force && !textLooksReservation(blob)) continue;
      el.textContent = 'Weekly class reservations';
      el.setAttribute('data-mi-fresh-kv', '1');
    }
  }

  function decorateOperators() {
    var F = window.MIFreshness;
    if (!F || !isOperatorsPath()) return;
    var main = document.querySelector('main') || document.body;

    if (!main.querySelector('#freshnessBanner, .fresh-banner')) {
      var need = F.platformsNeedingRefresh(null);
      var html = F.bannerHtml(need, F.platLabel);
      if (html) {
        var wrap = document.createElement('div');
        wrap.innerHTML = html;
        var el = wrap.firstElementChild;
        el.id = 'freshnessBanner';
        el.classList.add('fresh-banner-spa');
        var heading = main.querySelector('h1');
        if (heading && heading.parentElement) heading.parentElement.insertBefore(el, heading.nextSibling);
        else main.insertBefore(el, main.firstChild);
      }
    }

    var table = main.querySelector('table');
    if (table) {
      var heads = Array.prototype.map.call(table.querySelectorAll('thead th'), function (th) {
        return (th.textContent || '').trim();
      });
      var enrolledIdx = heads.findIndex(function (h) { return /^Enrolled/i.test(h); });
      var platformIdx = heads.findIndex(function (h) { return /^Platform/i.test(h); });
      var nameIdx = heads.findIndex(function (h) { return /^(Operator|Brand|Name)/i.test(h); });
      if (enrolledIdx >= 0) {
        var enrolledTh = table.querySelectorAll('thead th')[enrolledIdx];
        if (enrolledTh && /^Enrolled$/i.test(enrolledTh.textContent.trim())) {
          enrolledTh.textContent = 'Enrolled / reservations';
        }
        table.querySelectorAll('tbody tr').forEach(function (tr) {
          var cells = tr.children;
          if (!cells || cells.length <= enrolledIdx) return;
          var name = nameIdx >= 0 ? (cells[nameIdx].textContent || '').trim() : '';
          var plat = platformIdx >= 0 ? (cells[platformIdx].textContent || '').trim() : '';
          var platKey = plat.toLowerCase().replace(/\s+/g, '');
          if (platKey === 'unleashed' || /unleashed/i.test(plat)) platKey = 'unleashed';
          var isRes = isResName(name, platKey);
          var td = cells[enrolledIdx];
          if (isRes) {
            blankZeroTextNode(td);
            if (!td.getAttribute('title')) td.setAttribute('title', 'Weekly class reservations · not unique kids');
          }
          if (tr.getAttribute('data-mi-fresh') === '1' && tr.querySelector('.mi-fresh-extra')) {
            hideEstIn(tr, isRes);
            return;
          }
          if (tr.querySelector('.mi-fresh-extra')) {
            tr.querySelector('.mi-fresh-extra').remove();
          }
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
          if (sparkPts && sparkPts.length) {
            var spark = document.createElement('div');
            spark.innerHTML = F.sparklineHtml(sparkPts);
            extra.appendChild(spark);
          }
          if (extra.childNodes.length) td.appendChild(extra);
          tr.setAttribute('data-mi-fresh', '1');
          hideEstIn(tr, isRes);
        });
      }
    }

    relabelEnrolledLeaves(main, false);
    // Drawers sit in <aside>; React swaps the panel — re-apply on every decorateAll/MutationObserver pass.
    decorateDrawers(document.body);
    hideEstIn(main, false);
  }

  function decorateMap() {
    if (!isMapPath()) return;
    var root = document.querySelector('main') || document.body;
    var tables = root.querySelectorAll('table');
    tables.forEach(function (table) {
      var heads = Array.prototype.map.call(table.querySelectorAll('thead th'), function (th) {
        return (th.textContent || '').trim();
      });
      var enrolledIdx = heads.findIndex(function (h) { return /^Enrolled/i.test(h); });
      var brandIdx = heads.findIndex(function (h) { return /^(Brand|Operator)/i.test(h); });
      if (enrolledIdx < 0) return;
      var enrolledTh = table.querySelectorAll('thead th')[enrolledIdx];
      // Keep mixed header; rows get the reservation title.
      table.querySelectorAll('tbody tr').forEach(function (tr) {
        var cells = tr.children;
        if (!cells || cells.length <= enrolledIdx) return;
        var name = brandIdx >= 0 ? (cells[brandIdx].textContent || '').trim() : '';
        if (!isResName(name, '') && !textLooksReservation(tr.textContent || '')) return;
        var td = cells[enrolledIdx];
        blankZeroTextNode(td);
        if (!td.getAttribute('title')) td.setAttribute('title', 'Weekly class reservations · not unique kids');
        hideEstIn(tr, true);
      });
    });
    relabelEnrolledLeaves(root, false);
    decorateDrawers(document.body);
    hideEstIn(root, false);
    // Hide empty-labeled Est rows left by the chunk patch
    root.querySelectorAll('aside div, aside dt, aside span').forEach(function (el) {
      if ((el.textContent || '').trim() === '' && el.previousSibling == null) return;
    });
  }

  function decorateMarkets() {
    if (!isMarketsPath()) return;
    var root = document.querySelector('main') || document.body;
    root.querySelectorAll('h2, h3, h4, p, span, div').forEach(function (el) {
      if (el.getAttribute && el.getAttribute('data-mi-fresh-kv') === '1') return;
      if (!el.childNodes || el.childNodes.length !== 1 || el.childNodes[0].nodeType !== 3) return;
      if ((el.textContent || '').trim() === 'Operator mix (by enrolled)') {
        el.textContent = 'Operator mix';
        el.setAttribute('data-mi-fresh-kv', '1');
      }
    });
    var mixRows = root.querySelectorAll('aside span.truncate, [class*="mix"] span, aside button span, aside div span');
    mixRows.forEach(function (el) {
      if (el.getAttribute && el.getAttribute('data-mi-fresh-mix') === '1') return;
      if (!el.childNodes || el.childNodes.length !== 1 || el.childNodes[0].nodeType !== 3) return;
      var name = (el.textContent || '').trim();
      if (!isResName(name, '')) return;
      if (/weekly class reservations/i.test(name) || name.length > 48) {
        el.setAttribute('data-mi-fresh-mix', '1');
        return;
      }
      el.textContent = name + ' · weekly class reservations';
      if (!el.getAttribute('title')) el.setAttribute('title', 'Weekly class reservations · not unique kids');
      el.setAttribute('data-mi-fresh-mix', '1');
    });
    hideEstIn(root, false);
  }

  function decorateBriefing() {
    var F = window.MIFreshness;
    if (!F || isStaticHub() || !isBriefingView()) return;
    var main = document.querySelector('main') || document.body;
    if (!main.querySelector('#freshnessBanner, .fresh-banner')) {
      var need = F.platformsNeedingRefresh(null);
      var html = F.bannerHtml(need, F.platLabel);
      var wrap = document.createElement('div');
      if (html) wrap.innerHTML = html;
      else wrap.innerHTML = '<div class="fresh-banner" id="freshnessBanner" hidden></div>';
      var el = wrap.firstElementChild;
      el.id = 'freshnessBanner';
      el.classList.add('fresh-banner-spa');
      var heading = main.querySelector('h1, header');
      if (heading && heading.parentElement) heading.parentElement.insertBefore(el, heading.nextSibling);
      else main.insertBefore(el, main.firstChild);
    }
    if (!document.getElementById('staleBrandsDrill') && F.staleBrandsHtml) {
      var bh = F.staleBrandsHtml();
      if (bh) {
        var drill = document.createElement('div');
        drill.id = 'staleBrandsDrill';
        drill.innerHTML = bh;
        var banner = document.getElementById('freshnessBanner');
        if (banner) banner.insertAdjacentElement('afterend', drill);
        else main.insertBefore(drill, main.firstChild);
      }
    }
    // Fix the preview "enrolled" KPI so it excludes Unleashed (and add reservations).
    if (!main.getAttribute('data-mi-brief-kpi')) {
      var sites = (window.MARKETINTEL && window.MARKETINTEL.snapshots &&
        window.MARKETINTEL.snapshots[window.MARKETINTEL.snapshots.length - 1].sites) ||
        (window.__INTEL_SITES__) || null;
      var enrolled = F.sumEnrolled && sites ? F.sumEnrolled(sites) : null;
      var reservations = F.sumReservations && sites ? F.sumReservations(sites) : null;
      var labels = main.querySelectorAll('div, span, p, dt');
      for (var i = 0; i < labels.length; i++) {
        var el = labels[i];
        if (!el.childNodes || el.childNodes.length !== 1 || el.childNodes[0].nodeType !== 3) continue;
        if ((el.textContent || '').trim().toLowerCase() !== 'enrolled') continue;
        var parent = el.parentElement;
        var val = parent && parent.querySelector('[class*="value"], .tabular, strong');
        if (!val) {
          // sibling
          val = el.previousElementSibling || el.nextElementSibling;
        }
        if (val && enrolled != null) {
          var shown = val.textContent || '';
          if (/[0-9]/.test(shown)) val.textContent = Number(enrolled).toLocaleString('en-US');
        }
        var note = parent ? parent.querySelector('p, .note, [class*="note"]') : null;
        if (note && reservations != null) {
          note.textContent = 'Excludes weekly class reservations (' +
            Number(reservations).toLocaleString('en-US') + '). Not unique kids.';
        }
      }
      main.setAttribute('data-mi-brief-kpi', '1');
    }
    hideEstIn(main, false);
    relabelEnrolledLeaves(main, false);
  }

  function decorateAll() {
    if (isOperatorsPath()) decorateOperators();
    if (isMapPath()) decorateMap();
    if (isMarketsPath()) decorateMarkets();
    if (isBriefingView()) decorateBriefing();
    decorateDrawers(document.body);
  }

  function boot() {
    waitF().then(function () {
      decorateAll();
      var pending = false;
      var obs = new MutationObserver(function () {
        if (pending) return;
        pending = true;
        requestAnimationFrame(function () {
          pending = false;
          decorateAll();
        });
      });
      obs.observe(document.body, { childList: true, subtree: true });
      window.addEventListener('popstate', function () { setTimeout(decorateAll, 80); });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
