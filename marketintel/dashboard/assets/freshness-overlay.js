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

  function getIntelSites() {
    if (window.MARKETINTEL && window.MARKETINTEL.snapshots && window.MARKETINTEL.snapshots.length) {
      var snap = window.MARKETINTEL.snapshots[window.MARKETINTEL.snapshots.length - 1];
      if (snap && Array.isArray(snap.sites)) return snap.sites;
    }
    if (Array.isArray(window.__INTEL_SITES__)) return window.__INTEL_SITES__;
    return null;
  }

  function sitesByPlatform(sites) {
    var map = {};
    (sites || []).forEach(function (s) {
      var p = String(s.platform || '').toLowerCase();
      if (!p) return;
      (map[p] = map[p] || []).push(s);
    });
    return map;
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
    // The Map site-drawer footnote mentions Urban Air on every site
    // ("Urban Air pass pricing is excluded"). Ignore that stock sentence
    // so non-Unleashed drawers are not treated as reservation brands.
    blob = String(blob).replace(/Urban Air pass pricing is excluded\.?/gi, '');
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

  var EST_LABELS = {
    'Est. annual': 1,
    'Est. annual $': 1,
    'Est. annual tuition': 1,
    'Est. monthly': 1,
    'Est. monthly $': 1,
    'Est. monthly tuition': 1,
    'Est $/mo': 1,
    'Est. $/mo': 1,
    'Est. monthly tuition': 1
  };

  function isInBasisNote(el) {
    if (!el || !el.closest) return false;
    if (el.closest('#estBasisNote, [data-est-basis-note], .est-basis-note')) return true;
    // Markets only. Never read textContent of main/table/large ancestors — that
    // serializes the whole page and froze Operators when hideEstIn walked labels.
    if (!isMarketsPath()) return false;
    var node = el;
    for (var i = 0; i < 6 && node; i++) {
      var tag = node.tagName && node.tagName.toUpperCase();
      if (tag === 'MAIN' || tag === 'BODY' || tag === 'HTML' || tag === 'TABLE' || tag === 'NAV' || tag === 'HEADER') break;
      if (node.id === 'root' || node.id === 'app' || node.id === 'mTable' || node.id === 'tiles') break;
      if (node.children && node.children.length > 8) break;
      var txt = '';
      if (node.childNodes && node.childNodes.length === 1 && node.childNodes[0].nodeType === 3) {
        txt = (node.textContent || '').trim();
      } else if (tag === 'P' || (node.className && /note|basis/i.test(String(node.className)))) {
        txt = (node.textContent || '').trim();
      }
      if (txt && /Est\.?\s*annual \$ covers sites assigned/i.test(txt) && txt.length > 40) return true;
      node = node.parentElement;
    }
    return false;
  }

  function isEstLabel(raw, el) {
    raw = (raw || '').trim();
    if (!raw || raw.length > 40) return false;
    if (/covers sites assigned/i.test(raw)) return false;
    if (el && isMarketsPath() && isInBasisNote(el)) return false;
    return !!EST_LABELS[raw];
  }

  function isForbiddenHideTarget(el) {
    if (!el || !el.tagName) return true;
    var tag = el.tagName.toUpperCase();
    if (tag === 'MAIN' || tag === 'BODY' || tag === 'HTML' || tag === 'HEADER' || tag === 'NAV') return true;
    if (el.id === 'root' || el.id === 'app' || el.id === 'tiles' || el.id === 'mTable') return true;
    if (el.querySelector && (el.querySelector('table') || el.querySelector('nav') || el.querySelector('#mTable, #tiles, .leaflet-container'))) return true;
    if (el.querySelectorAll) {
      if (el.querySelectorAll('tr').length > 8) return true;
      if (el.querySelectorAll('p, .tile, .chip').length > 12) return true;
    }
    if (el.children && el.children.length > 16) return true;
    return false;
  }

  function hideEstRow(el) {
    if (!el) return;
    if (isInBasisNote(el)) return;
    var row = el.closest && el.closest('tr, .row, [class*="row"]');
    var p = el.parentElement;
    if (!row || row === el) {
      // Operators drawer: <div class="flex justify-between"><dt>Est.…</dt><dd>…</dd></div>
      if (p && p.querySelector && p.querySelector('dt') && p.querySelector('dd')) row = p;
      else row = p;
    }
    if (row && isForbiddenHideTarget(row)) {
      // Do not climb to main/body/#root/the markets table. Hide only the label row if it is tight.
      if (p && p !== row && !isForbiddenHideTarget(p) && p.querySelector && p.querySelector('dt') && p.querySelector('dd')) {
        row = p;
      } else {
        return;
      }
    }
    if (row && row.style && !isForbiddenHideTarget(row)) {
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
      if (!isEstLabel(raw, el)) continue;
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
      if (isEstLabel(raw, el)) {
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
      var need = F.platformsNeedingRefresh(sitesByPlatform(getIntelSites()));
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
    // Never run page-wide hideEstIn on Markets: the basis note starts with
    // "Est. annual $" and the page mentions The Little Gym, which previously
    // hid <main>. Only Unleashed drawers (via decorateDrawers) hide Est rows.
    decorateDrawers(root);
  }

  function decorateBriefing() {
    var F = window.MIFreshness;
    if (!F || isStaticHub() || !isBriefingView()) return;
    var main = document.querySelector('main') || document.body;
    if (!main.querySelector('#freshnessBanner, .fresh-banner')) {
      var need = F.platformsNeedingRefresh(sitesByPlatform(getIntelSites()));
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
    // Enrolled KPI: this pull's real reads only (excludes carried TeamUnify /
    // held ActiveNet-Daxko). Reservations stay a separate this-pull figure.
    // Retry until sites or the enrollment log can supply the this-pull total —
    // the SPA may hydrate after the first decorate pass.
    {
      var sites = getIntelSites();
      var enrolled = F.sumEnrolledThisPull && sites ? F.sumEnrolledThisPull(sites) : null;
      var reservations = F.sumReservationsThisPull && sites ? F.sumReservationsThisPull(sites) : null;
      if (enrolled == null) {
        var st = F.getState && F.getState();
        var log = st && st.log;
        if (log && Array.isArray(log.rows)) {
          var dates = (log.dates || log.rows.map(function (r) { return r.date; })).slice().sort();
          var last = dates[dates.length - 1];
          var all = log.rows.filter(function (r) { return r.date === last && r.platform === 'ALL'; })[0];
          var unl = log.rows.filter(function (r) { return r.date === last && r.platform === 'unleashed'; })[0];
          if (all && all.enrolled_total_fresh != null) {
            var res = unl && unl.enrolled_total_fresh != null ? unl.enrolled_total_fresh : 0;
            enrolled = all.enrolled_total_fresh - res;
            if (reservations == null && unl) reservations = unl.enrolled_total_fresh;
          }
        }
      }
      if (enrolled != null) {
        var want = Number(enrolled).toLocaleString('en-US');
        var labels = main.querySelectorAll('div, span, p, dt, dd, h2, h3, strong');
        var patched = false;
        for (var i = 0; i < labels.length; i++) {
          var el = labels[i];
          var raw = (el.textContent || '').trim();
          if (raw.toLowerCase() !== 'enrolled' && raw.toLowerCase() !== 'enrolled · fresh reads this week') continue;
          var parent = el.parentElement || el;
          var val = parent.querySelector('p.font-display, [class~="tabular"]');
          if (!val || val === el) {
            var kids = parent.children;
            for (var k = 0; k < kids.length; k++) {
              if (kids[k] !== el && kids[k].tagName === 'P' && /font-display|tabular/.test(kids[k].className || '')) {
                val = kids[k]; break;
              }
            }
          }
          if (!val || val === el) val = el.previousElementSibling;
          if (val && val !== el && (val.textContent || '').trim() !== want) {
            val.textContent = want;
            patched = true;
          }
          if (el.textContent.trim() !== 'Enrolled · fresh reads this week') el.textContent = 'Enrolled · fresh reads this week';
          var note = null;
          var ps = parent.querySelectorAll('p');
          for (var n = 0; n < ps.length; n++) {
            if (ps[n] === val || ps[n] === el) continue;
            if (/seats|reservations|week|excludes|held|carried/i.test(ps[n].textContent || '')) { note = ps[n]; break; }
          }
          if (note && note !== val) {
            var stockTotal = F.sumEnrolled && sites ? F.sumEnrolled(sites) : null;
            if (stockTotal == null) {
              // SPA pages don't expose sites; derive latest-known enrolled (Unleashed excluded)
              // from the log's per-platform rows, never from the ALL row (it mixes reservations).
              var stL = F.getState && F.getState();
              var lg = stL && stL.log;
              if (lg && Array.isArray(lg.rows)) {
                var ds = (lg.dates || lg.rows.map(function (r) { return r.date; })).slice().sort();
                var ld = ds[ds.length - 1];
                var sum = null;
                lg.rows.forEach(function (r) {
                  if (r.date !== ld || r.platform === 'ALL' || String(r.platform).toLowerCase() === 'unleashed') return;
                  if (r.enrolled_total != null) sum = (sum || 0) + r.enrolled_total;
                });
                stockTotal = sum;
              }
            }
            var want_note = "Seats re-read in this week's pull. Carried or held values are not included. Excludes weekly class reservations" +
              (reservations != null ? ' (' + Number(reservations).toLocaleString('en-US') + ')' : '') +
              '. Not unique kids.' +
              (stockTotal != null && Number(stockTotal) !== Number(enrolled)
                ? ' The Hub shows ' + Number(stockTotal).toLocaleString('en-US') + ' = latest known (incl. held); the gap is held values, not a drop.'
                : '');
            if (note.textContent !== want_note) note.textContent = want_note;
          }
        }
        if (!patched) {
          var nodes = main.querySelectorAll('div, span, strong, p');
          for (var j = 0; j < nodes.length; j++) {
            var n = nodes[j];
            if (!n.childNodes || n.childNodes.length !== 1 || n.childNodes[0].nodeType !== 3) continue;
            if ((n.textContent || '').trim() === '124,515') {
              n.textContent = want;
              patched = true;
              break;
            }
          }
        }
      }
    }
    hideEstIn(main, false);
    relabelEnrolledLeaves(main, false);
  }

  function undoHiddenShell() {
    var shells = document.querySelectorAll('main, body, html, #root, #app');
    var undone = false;
    for (var i = 0; i < shells.length; i++) {
      var el = shells[i];
      if (el === document.documentElement || el === document.body) {
        // Only undo body/html if we marked them.
        if (el.getAttribute && el.getAttribute('data-mi-hide-est') === '1') {
          el.style.display = '';
          el.removeAttribute('data-mi-hide-est');
          undone = true;
        }
        continue;
      }
      var cs = (window.getComputedStyle && window.getComputedStyle(el)) || {};
      var weHid = el.getAttribute && el.getAttribute('data-mi-hide-est') === '1';
      var inlineNone = el.style && el.style.display === 'none';
      var computedNone = cs.display === 'none';
      var zeroMain = isMarketsPath() && el.tagName === 'MAIN' && el.offsetHeight === 0;
      if (weHid || inlineNone || computedNone || zeroMain) {
        el.style.display = '';
        el.style.visibility = '';
        if (el.removeAttribute) el.removeAttribute('data-mi-hide-est');
        undone = true;
      }
    }
    // Also unhide any forbidden target we marked.
    var marked = document.querySelectorAll('[data-mi-hide-est="1"]');
    for (var j = 0; j < marked.length; j++) {
      if (isForbiddenHideTarget(marked[j])) {
        marked[j].style.display = '';
        marked[j].removeAttribute('data-mi-hide-est');
        undone = true;
      }
    }
    if (undone) {
      try { console.warn('[MI freshness] restored a hidden page shell (main/#root/body) after Est. hide'); } catch (e) {}
    }
  }

  function decorateAll() {
    if (isOperatorsPath()) decorateOperators();
    if (isMapPath()) decorateMap();
    if (isMarketsPath()) decorateMarkets();
    if (isBriefingView()) decorateBriefing();
    decorateDrawers(document.body);
    undoHiddenShell();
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
