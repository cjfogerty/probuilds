/* Shared Market Intel nav + theme. Safe overlay: never hides main/body/html/#root. */
(function () {
  'use strict';
  var KEY = 'mi-theme';
  var LIGHT_TILE = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}';
  var DARK_TILE = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}';

  var LINKS = [
    { id: 'hub', label: 'Hub', file: 'index.html', spa: false, match: function (p) { return /\/dashboard\/?$/.test(p) || /\/index(?:\.html)?$/.test(p); } },
    { id: 'briefing', label: 'Briefing', file: 'briefing.html', spa: true, match: function (p) { return /\/briefing(?:\.html)?$/.test(p); } },
    { id: 'operators', label: 'Operators', file: 'brands.html', spa: true, match: function (p) { return /\/brands(?:\.html)?$/.test(p); } },
    { id: 'programs', label: 'Programs', file: 'programs.html', spa: false, match: function (p) { return /\/programs(?:\.html)?$/.test(p); } },
    { id: 'products', label: 'Products', file: 'products.html', spa: false, match: function (p) { return /\/products(?:\.html)?$/.test(p); } },
    { id: 'markets', label: 'Markets', file: 'markets.html', spa: true, match: function (p) { return /\/markets(?:\.html)?$/.test(p); } },
    { id: 'map', label: 'Map', file: 'map.html', spa: true, match: function (p) { return /\/map(?:\.html)?$/.test(p); } },
    { id: 'quality', label: 'Quality', file: 'quality.html', spa: true, match: function (p) { return /\/quality(?:\.html)?$/.test(p); } },
    { id: 'build', label: 'In build', file: 'build.html', spa: true, match: function (p) { return /\/build(?:\.html)?$/.test(p); } }
  ];

  function basePath() {
    var p = location.pathname || '';
    var m = p.match(/^(.*\/dashboard)(?:\/|$)/);
    if (m) return m[1].replace(/\/+$/, '') + '/';
    if (/\.html$/.test(p)) return p.replace(/\/[^/]+$/, '/');
    return p.replace(/\/+$/, '') + '/';
  }
  function pathNow() {
    return (location.pathname || '').replace(/\/+$/, '') || '/';
  }
  function isSpaShell() {
    return !!(document.querySelector('script[src*="index-QpLz1o19"]') || window.__TSS_START_OPTIONS__);
  }
  function currentId() {
    var p = pathNow();
    // Bare /dashboard is Hub on a full load of index.html, Briefing only after SPA client nav.
    if (/\/dashboard$/.test(p) || /\/dashboard\/index(?:\.html)?$/.test(p) === false && /\/dashboard$/.test(p)) {
      /* handled below */
    }
    var i;
    for (i = 0; i < LINKS.length; i++) {
      if (LINKS[i].id !== 'hub' && LINKS[i].match(p)) return LINKS[i].id;
    }
    if (/\/dashboard$/.test(p) || /\/index(?:\.html)?$/.test(p) || /\/dashboard\/?$/.test(location.pathname)) {
      if (isSpaShell() && !/index\.html$/.test(location.pathname) && document.querySelector('header, nav')) {
        // Distinguish Hub (static index.html) vs Briefing (SPA at /).
        if (document.getElementById('hubSearch') || document.getElementById('brandCards') || document.getElementById('kEnrolled')) return 'hub';
        return 'briefing';
      }
      if (document.getElementById('hubSearch') || document.getElementById('brandCards')) return 'hub';
      return isSpaShell() ? 'briefing' : 'hub';
    }
    return '';
  }
  function hrefFor(link) {
    return basePath() + link.file;
  }

  function storedTheme() {
    try {
      var v = localStorage.getItem(KEY);
      if (v === 'light' || v === 'dark' || v === 'auto') return v;
    } catch (e) {}
    return 'auto';
  }
  function resolvedTheme(mode) {
    mode = mode || storedTheme();
    if (mode === 'light' || mode === 'dark') return mode;
    try {
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } catch (e) { return 'light'; }
  }
  function applyTheme(mode) {
    mode = mode || storedTheme();
    var resolved = resolvedTheme(mode);
    var d = document.documentElement;
    d.setAttribute('data-mi-theme', mode);
    d.setAttribute('data-theme', resolved);
    d.style.colorScheme = resolved;
    var metas = document.querySelectorAll('meta[name="theme-color"]');
    var i, m;
    for (i = 0; i < metas.length; i++) {
      m = metas[i];
      /* Drop media-restricted tags so the resolved color always applies. */
      m.removeAttribute('media');
      m.setAttribute('content', resolved === 'dark' ? '#0a0e14' : '#f9f9f7');
    }
    try { localStorage.setItem(KEY, mode); } catch (e) {}
    syncThemeButtons(mode);
    syncMapTiles(resolved);
  }
  function syncThemeButtons(mode) {
    mode = mode || storedTheme();
    var nodes = document.querySelectorAll('[data-theme-set]');
    var i, el;
    for (i = 0; i < nodes.length; i++) {
      el = nodes[i];
      el.setAttribute('aria-pressed', el.getAttribute('data-theme-set') === mode ? 'true' : 'false');
    }
  }

  function syncMapTiles(resolved) {
    var want = resolved === 'light' ? 'World_Light_Gray_Base' : 'World_Dark_Gray_Base';
    var other = resolved === 'light' ? 'World_Dark_Gray_Base' : 'World_Light_Gray_Base';
    var url = resolved === 'light' ? LIGHT_TILE : DARK_TILE;
    var imgs = document.querySelectorAll('.leaflet-tile, .leaflet-tile-pane img');
    var i, img;
    for (i = 0; i < imgs.length; i++) {
      img = imgs[i];
      if (img.src && img.src.indexOf(other) !== -1) {
        img.src = img.src.replace(other, want);
      }
    }
    try {
      if (!window.L) return;
      document.querySelectorAll('.leaflet-container').forEach(function (el) {
        var map = el._leaflet_map || (el._leaflet && el._leaflet.map);
        /* Leaflet stores the map id on the element. */
        var lid = el._leaflet_id;
        if (!map && window.L && L.Map && lid && L.Util) {
          /* walk layers via prototype registry if present */
        }
        if (map && map.eachLayer) {
          map.eachLayer(function (layer) {
            if (layer.setUrl && layer._url && /World_(Dark|Light)_Gray_Base/.test(layer._url)) {
              layer.setUrl(url);
            }
          });
        }
      });
      /* Also patch any leaflet tile layers hanging off window maps. */
      if (window.L && L.DomUtil) {
        Object.keys(L.Map ? (L.Map._maps || {}) : {}).forEach(function () {});
      }
    } catch (e) {}
    /* Direct layer setUrl via Leaflet map lookup */
    try {
      document.querySelectorAll('.leaflet-container').forEach(function (el) {
        var id = el._leaflet_id;
        if (!id || !window.L) return;
        /* In Leaflet 1.x the map is L.Map instance; find via _container */
      });
      if (window.L && L.Map) {
        var maps = [];
        document.querySelectorAll('.leaflet-container').forEach(function (el) {
          /* standard undocumented: el._leaflet */
        });
      }
    } catch (e2) {}
    /* Hook Leaflet layers by iterating all tile panes' parent maps stored in L */
    trySwapLeaflet(url);
  }
  function trySwapLeaflet(url) {
    try {
      document.querySelectorAll('.leaflet-container').forEach(function (el) {
        var map = findLeafletMap(el);
        if (!map || !map.eachLayer) return;
        map.eachLayer(function (layer) {
          if (layer && layer.setUrl && layer._url && /World_(Dark|Light)_Gray_Base/.test(String(layer._url))) {
            if (layer._url !== url) layer.setUrl(url);
          }
        });
      });
    } catch (e) {}
  }
  function findLeafletMap(el) {
    if (!el) return null;
    if (el._leaflet_map) return el._leaflet_map;
    try {
      var k;
      for (k in el) {
        if (k.indexOf('_leaflet') === 0 && el[k] && el[k].eachLayer && el[k].getContainer && el[k].getContainer() === el) {
          return el[k];
        }
      }
    } catch (e) {}
    return null;
  }

  function markOldSpaHeader() {
    var headers = document.querySelectorAll('header');
    var i, h, nav, txt;
    for (i = 0; i < headers.length; i++) {
      h = headers[i];
      if (h.id === 'mi-chrome') continue;
      nav = h.querySelector('nav[aria-label="Primary"], nav');
      txt = (nav && nav.textContent) || '';
      if (nav && /Briefing/.test(txt) && /Operators/.test(txt) && /In build/.test(txt)) {
        h.setAttribute('data-mi-old-spa-nav', '1');
      }
    }
  }

  function setActive() {
    var id = currentId();
    document.querySelectorAll('#mi-chrome .mi-chrome-nav a, #mi-chrome-panel a').forEach(function (a) {
      var on = a.getAttribute('data-mi-nav') === id;
      if (on) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  }

  function closeMenu() {
    document.documentElement.classList.remove('mi-chrome-open');
    var btn = document.querySelector('.mi-chrome-menu');
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }
  function toggleMenu() {
    var open = document.documentElement.classList.toggle('mi-chrome-open');
    var btn = document.querySelector('.mi-chrome-menu');
    if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function isSpaLink(link) {
    return !!link.spa;
  }
  function currentlyInSpa() {
    return isSpaShell() && !document.getElementById('hubSearch') && !document.querySelector('.programs-page') && !document.querySelector('.shell-bar') && !document.querySelector('.mk-head');
  }

  function onNavClick(ev, link) {
    /* Real href always set so open-in-new-tab and a full reload work.
       Inside the SPA, client-route to other SPA pages so we don't drop state. */
    if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button) return;
    closeMenu();
    if (!currentlyInSpa() || !isSpaLink(link)) return; /* let the browser follow href */
    /* Markets: prefer static markets.html on a full load; from SPA, going to /markets is the SPA view.
       Use the real .html href for a reliable reload, except when both ends are SPA (not Markets static). */
    if (link.id === 'markets') return; /* full load of markets.html — the static page is the direct-load target */
    ev.preventDefault();
    var dest = basePath() + link.file.replace(/\.html$/, '');
    /* briefing.html → /briefing (route alias) */
    if (location.pathname.replace(/\/+$/, '') + '.html' === dest + '.html' || pathNow() === dest.replace(/\/+$/, '')) {
      return;
    }
    try {
      history.pushState(null, '', dest + location.search + location.hash);
      window.dispatchEvent(new PopStateEvent('popstate'));
      setTimeout(function () { setActive(); markOldSpaHeader(); }, 50);
      setTimeout(function () { setActive(); markOldSpaHeader(); }, 400);
    } catch (e) {
      location.href = hrefFor(link);
    }
  }

  function renderBar() {
    if (document.getElementById('mi-chrome')) {
      setActive();
      syncThemeButtons();
      return;
    }
    document.documentElement.classList.add('mi-chrome-on');
    if (isSpaShell()) document.documentElement.classList.add('mi-chrome-spa');
    var mode = storedTheme();
    var header = document.createElement('header');
    header.id = 'mi-chrome';
    header.className = 'mi-chrome';
    header.setAttribute('role', 'banner');
    var brand = document.createElement('a');
    brand.className = 'mi-chrome-brand';
    brand.href = hrefFor(LINKS[0]);
    brand.title = 'Market Intel hub';
    brand.innerHTML = '<span class="mi-chrome-logo">MI</span><span class="mi-chrome-titles"><span class="mi-chrome-name">Market Intel</span><span class="mi-chrome-tag">Youth enrichment census</span></span>';
    var nav = document.createElement('nav');
    nav.className = 'mi-chrome-nav';
    nav.setAttribute('aria-label', 'Primary');
    var panel = document.createElement('div');
    panel.id = 'mi-chrome-panel';
    panel.setAttribute('hidden', 'hidden');
    panel.setAttribute('aria-label', 'Primary');
    LINKS.forEach(function (link) {
      function makeA() {
        var a = document.createElement('a');
        a.href = hrefFor(link);
        a.textContent = link.label;
        a.setAttribute('data-mi-nav', link.id);
        a.addEventListener('click', function (ev) { onNavClick(ev, link); });
        return a;
      }
      nav.appendChild(makeA());
      panel.appendChild(makeA());
    });
    var end = document.createElement('div');
    end.className = 'mi-chrome-end';
    var search = document.createElement('button');
    search.type = 'button';
    search.className = 'mi-chrome-search';
    search.setAttribute('aria-label', 'Search');
    search.innerHTML = '<span class="mi-chrome-search-label">Search</span><kbd>⌘K</kbd>';
    search.addEventListener('click', function () {
      var ev = new KeyboardEvent('keydown', { key: 'k', code: 'KeyK', metaKey: true, ctrlKey: true, bubbles: true });
      window.dispatchEvent(ev);
      var btn = document.querySelector('header[data-mi-old-spa-nav] button[aria-label="Search"], header[data-mi-old-spa-nav] button kbd');
      if (btn && btn.closest) {
        var b = btn.closest('button') || document.querySelector('header[data-mi-old-spa-nav] button[aria-label="Search"]');
        if (b) b.click();
      }
    });
    var theme = document.createElement('div');
    theme.className = 'mi-chrome-theme';
    theme.setAttribute('role', 'group');
    theme.setAttribute('aria-label', 'Theme');
    [['light', 'Light'], ['dark', 'Dark'], ['auto', 'Auto']].forEach(function (pair) {
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('data-theme-set', pair[0]);
      b.textContent = pair[1];
      b.setAttribute('aria-label', pair[1] + ' theme');
      b.setAttribute('aria-pressed', pair[0] === mode ? 'true' : 'false');
      b.addEventListener('click', function () { applyTheme(pair[0]); });
      theme.appendChild(b);
    });
    var menu = document.createElement('button');
    menu.type = 'button';
    menu.className = 'mi-chrome-menu';
    menu.setAttribute('aria-label', 'Open page menu');
    menu.setAttribute('aria-expanded', 'false');
    menu.setAttribute('aria-controls', 'mi-chrome-panel');
    menu.innerHTML = '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path fill="currentColor" d="M2 4h14v1.5H2zm0 4.25h14v1.5H2zm0 4.25h14V14H2z"/></svg>';
    menu.addEventListener('click', toggleMenu);
    end.appendChild(search);
    end.appendChild(theme);
    end.appendChild(menu);
    header.appendChild(brand);
    header.appendChild(nav);
    header.appendChild(end);
    document.documentElement.classList.add('mi-chrome-on');
    document.body.insertBefore(header, document.body.firstChild);
    document.body.insertBefore(panel, header.nextSibling);
    /* Panel hidden attr is toggled via class on html; keep it in the DOM. */
    panel.removeAttribute('hidden');
    setActive();
    markOldSpaHeader();
  }

  function boot() {
    applyTheme(storedTheme());
    if (document.body) renderBar();
    markOldSpaHeader();
    try {
      if (window.matchMedia) {
        var mq = window.matchMedia('(prefers-color-scheme: dark)');
        var fn = function () { if (storedTheme() === 'auto') applyTheme('auto'); };
        if (mq.addEventListener) mq.addEventListener('change', fn);
        else if (mq.addListener) mq.addListener(fn);
      }
    } catch (e) {}
    window.addEventListener('popstate', function () {
      setTimeout(function () { setActive(); markOldSpaHeader(); }, 40);
    });
    document.addEventListener('click', function (ev) {
      if (!document.documentElement.classList.contains('mi-chrome-open')) return;
      var t = ev.target;
      if (t && t.closest && (t.closest('#mi-chrome') || t.closest('#mi-chrome-panel'))) return;
      closeMenu();
    });
    var pending = false;
    var obs = new MutationObserver(function () {
      if (pending) return;
      pending = true;
      requestAnimationFrame(function () {
        pending = false;
        /* SPA hydrateRoot can strip data-theme off <html>. Put it back. */
        if (!document.documentElement.getAttribute('data-theme')) applyTheme(storedTheme());
        if (!document.getElementById('mi-chrome') && document.body) renderBar();
        markOldSpaHeader();
        setActive();
        syncMapTiles(resolvedTheme());
      });
    });
    if (document.body) {
      obs.observe(document.body, { childList: true, subtree: true });
    }
    try {
      obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'data-mi-theme', 'style'] });
    } catch (e2) {}
    var n = 0;
    var tick = setInterval(function () {
      n += 1;
      if (!document.documentElement.getAttribute('data-theme')) applyTheme(storedTheme());
      if (!document.getElementById('mi-chrome') && document.body) renderBar();
      markOldSpaHeader();
      setActive();
      if (n >= 20) clearInterval(tick);
    }, 250);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
