/* Market Intel map expand/shrink. Idempotent; safe if the SPA remounts the map. */
(function () {
  if (window.__miMapExpand) return;
  window.__miMapExpand = true;

  var KEY = "mi-map-layout";
  var ICON_EXPAND =
    '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5 9 7M2.5 13.5 7 9"/></svg>';
  var ICON_SHRINK =
    '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 6.5h-4v-4M2.5 9.5h4v4M9.5 6.5 14 2M6.5 9.5 2 14"/></svg>';

  var invalidateTimer = 0;
  var resizeObs = null;
  var observedPane = null;

  function layout() {
    try {
      return localStorage.getItem(KEY) === "expanded" ? "expanded" : "collapsed";
    } catch (e) {
      return "collapsed";
    }
  }
  function saveLayout(v) {
    try {
      localStorage.setItem(KEY, v);
    } catch (e) {}
  }

  function isMapRoute() {
    return /\/map(?:\.html)?(?:[?#]|$)/.test(location.pathname + location.search) ||
      document.querySelector(".leaflet-container") != null;
  }

  function textOf(el) {
    return ((el && el.textContent) || "").replace(/\s+/g, " ").trim();
  }

  function findPills() {
    var buttons = document.querySelectorAll("button");
    for (var i = 0; i < buttons.length; i++) {
      if (textOf(buttons[i]) !== "Filters") continue;
      if (buttons[i].className.indexOf("rounded-full") === -1) continue;
      var parent = buttons[i].parentElement;
      if (!parent) continue;
      var sibs = parent.querySelectorAll("button");
      for (var j = 0; j < sibs.length; j++) {
        if (textOf(sibs[j]) === "Share") return parent;
      }
    }
    return null;
  }

  function tag() {
    var leaflet = document.querySelector(".leaflet-container");
    if (!leaflet) return false;
    var pane = leaflet.closest(".relative") || leaflet.parentElement;
    if (pane) pane.setAttribute("data-mi", "map-pane");
    var col = pane && pane.parentElement;
    if (col) col.setAttribute("data-mi", "map-col");
    var mid = col && col.parentElement;
    if (mid) mid.setAttribute("data-mi", "mid");
    var page = mid && mid.parentElement;
    if (page) page.setAttribute("data-mi", "page");

    var pills = findPills();
    if (pills) {
      pills.setAttribute("data-mi", "pills");
      if (pills.parentElement) pills.parentElement.setAttribute("data-mi", "toolbar");
    }

    var grids = document.querySelectorAll("div.grid");
    for (var g = 0; g < grids.length; g++) {
      var gt = grids[g].textContent || "";
      if (gt.indexOf("Unmapped") !== -1 && gt.indexOf("Sites in view") !== -1) {
        grids[g].setAttribute("data-mi", "kpi");
        break;
      }
    }
    var lg = document.querySelector(".lg\\:grid-cols-7");
    if (lg) lg.setAttribute("data-mi", "kpi");

    var strongs = document.querySelectorAll("strong");
    for (var s = 0; s < strongs.length; s++) {
      if (textOf(strongs[s]) === "Sites" && strongs[s].parentElement && strongs[s].parentElement.parentElement) {
        strongs[s].parentElement.parentElement.setAttribute("data-mi", "table");
        break;
      }
    }

    var asides = document.querySelectorAll("aside");
    var detailRoot = null;
    for (var a = 0; a < asides.length; a++) {
      var cls = asides[a].className || "";
      if (cls.indexOf("w-[280px]") !== -1) asides[a].setAttribute("data-mi", "left-rail");
      if ((asides[a].textContent || "").indexOf("Share of observed supply") !== -1) {
        asides[a].setAttribute("data-mi", "right-rail");
      }
      var parent = asides[a].parentElement;
      if (
        parent &&
        (parent.className || "").indexOf("fixed") !== -1 &&
        cls.indexOf("max-w-md") !== -1
      ) {
        detailRoot = parent;
      }
    }

    document.querySelectorAll('[data-mi="detail"]').forEach(function (el) {
      if (el !== detailRoot) el.removeAttribute("data-mi");
    });
    if (detailRoot) {
      detailRoot.setAttribute("data-mi", "detail");
      var closeBtns = detailRoot.querySelectorAll("aside button");
      for (var c = 0; c < closeBtns.length; c++) {
        if (textOf(closeBtns[c]) === "Close") {
          closeBtns[c].setAttribute("data-mi-detail-close", "");
          break;
        }
      }
    }
    return true;
  }

  var lastSig = "";
  function applyClasses() {
    var root = document.documentElement;
    var mode = layout();
    var detailOpen = !!document.querySelector('[data-mi="detail"]');
    var sig = mode + "|" + (detailOpen ? "1" : "0") + "|" + (root.classList.contains("mi-filters-open") ? "1" : "0");
    var changed = sig !== lastSig;
    lastSig = sig;
    root.classList.toggle("mi-map-expanded", mode === "expanded");
    root.classList.toggle("mi-map-collapsed", mode === "collapsed");
    root.classList.toggle("mi-map-detail-open", detailOpen);
    if (mode !== "expanded") root.classList.remove("mi-filters-open");
    sizePane();
    updateToggle();
    observePane();
    if (changed) scheduleInvalidate();
  }

  function sizePane() {
    var pane = document.querySelector('[data-mi="map-pane"]');
    if (!pane) return;
    var slim =
      document.documentElement.classList.contains("mi-map-collapsed") &&
      document.documentElement.classList.contains("mi-map-detail-open");
    if (slim) {
      pane.style.setProperty("height", "120px", "important");
      pane.style.setProperty("min-height", "120px", "important");
      pane.style.setProperty("max-height", "120px", "important");
      pane.style.setProperty("flex", "0 0 120px", "important");
    } else {
      pane.style.removeProperty("height");
      pane.style.removeProperty("min-height");
      pane.style.removeProperty("max-height");
      pane.style.removeProperty("flex");
    }
  }

  function getLeafletMap() {
    var el = document.querySelector(".leaflet-container");
    if (!el) return null;
    if (el._leaflet_map && typeof el._leaflet_map.invalidateSize === "function") return el._leaflet_map;
    var fiberKey = Object.keys(el).find(function (k) {
      return k.indexOf("__reactFiber") === 0 || k.indexOf("__reactInternalInstance") === 0;
    });
    if (!fiberKey) return null;
    var f = el[fiberKey];
    for (var i = 0; i < 50 && f; i++) {
      var hook = f.memoizedState;
      for (var j = 0; j < 30 && hook; j++) {
        var v = hook.memoizedState;
        if (v && typeof v.invalidateSize === "function" && typeof v.getSize === "function") return v;
        if (v && v.current && typeof v.current.invalidateSize === "function") return v.current;
        hook = hook.next;
      }
      if (f.stateNode && typeof f.stateNode.invalidateSize === "function") return f.stateNode;
      f = f.return;
    }
    return null;
  }

  function invalidate() {
    var map = getLeafletMap();
    if (map && map.invalidateSize) {
      try {
        map.invalidateSize({ animate: false });
      } catch (e) {}
    }
    try {
      window.dispatchEvent(new Event("resize"));
    } catch (e) {}
  }

  function scheduleInvalidate() {
    clearTimeout(invalidateTimer);
    invalidateTimer = setTimeout(function () {
      requestAnimationFrame(function () {
        invalidate();
        setTimeout(invalidate, 80);
        setTimeout(invalidate, 250);
      });
    }, 16);
  }

  function observePane() {
    var pane = document.querySelector('[data-mi="map-pane"]') || document.querySelector(".leaflet-container");
    if (!pane || typeof ResizeObserver === "undefined") return;
    if (observedPane === pane) return;
    if (resizeObs) resizeObs.disconnect();
    observedPane = pane;
    resizeObs = new ResizeObserver(function () {
      scheduleInvalidate();
    });
    resizeObs.observe(pane);
    var leaf = document.querySelector(".leaflet-container");
    if (leaf && leaf !== pane) resizeObs.observe(leaf);
  }

  function ensureToggle() {
    var btn = document.getElementById("mi-map-toggle");
    if (!btn) {
      btn = document.createElement("button");
      btn.id = "mi-map-toggle";
      btn.type = "button";
      btn.addEventListener("click", function (e) {
        e.preventDefault();
        e.stopPropagation();
        toggle();
      });
      document.body.appendChild(btn);
    }
    var back = document.getElementById("mi-filters-backdrop");
    if (!back) {
      back = document.createElement("button");
      back.id = "mi-filters-backdrop";
      back.type = "button";
      back.setAttribute("aria-label", "Close filters");
      back.addEventListener("click", function () {
        document.documentElement.classList.remove("mi-filters-open");
      });
      document.body.appendChild(back);
    }
    updateToggle();
    positionToggle();
  }

  function updateToggle() {
    var btn = document.getElementById("mi-map-toggle");
    if (!btn) return;
    var expanded = layout() === "expanded";
    var hidden = !isMapRoute() || !document.querySelector(".leaflet-container");
    var label = expanded ? "Shrink" : "Expand";
    if (btn.dataset.miLabel !== label) {
      btn.dataset.miLabel = label;
      btn.innerHTML =
        (expanded ? ICON_SHRINK : ICON_EXPAND) +
        '<span class="mi-map-toggle-label">' + label + "</span>";
    }
    btn.setAttribute("aria-pressed", expanded ? "true" : "false");
    btn.setAttribute("aria-label", expanded ? "Shrink map" : "Expand map");
    btn.title = expanded ? "Shrink map (F or Esc)" : "Expand map (F)";
    btn.hidden = hidden;
  }

  function positionToggle() {
    var btn = document.getElementById("mi-map-toggle");
    if (!btn || btn.hidden) return;
    var pills = document.querySelector('[data-mi="pills"]');
    var share = null;
    if (pills) {
      var bs = pills.querySelectorAll("button");
      for (var i = 0; i < bs.length; i++) if (textOf(bs[i]) === "Share") share = bs[i];
    }
    if (!share) {
      btn.style.top = "64px";
      btn.style.right = "12px";
      btn.style.left = "auto";
      btn.style.height = "30px";
      return;
    }
    var r = share.getBoundingClientRect();
    btn.style.top = Math.round(r.top) + "px";
    btn.style.left = Math.round(r.right + 4) + "px";
    btn.style.right = "auto";
    btn.style.height = Math.round(r.height) + "px";
  }

  function toggle() {
    saveLayout(layout() === "expanded" ? "collapsed" : "expanded");
    applyClasses();
    positionToggle();
  }

  function onKey(e) {
    if (!isMapRoute()) return;
    var t = e.target;
    var tag = (t && t.tagName) || "";
    var typing =
      tag === "INPUT" ||
      tag === "TEXTAREA" ||
      tag === "SELECT" ||
      (t && t.isContentEditable);
    if (e.key === "Escape") {
      if (document.documentElement.classList.contains("mi-filters-open")) {
        document.documentElement.classList.remove("mi-filters-open");
        e.preventDefault();
        return;
      }
      if (layout() === "expanded") {
        saveLayout("collapsed");
        applyClasses();
        positionToggle();
        e.preventDefault();
      }
      return;
    }
    if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "f" || e.key === "F" || e.code === "KeyF") {
      e.preventDefault();
      toggle();
    }
  }

  var ticking = false;
  var tickTimer = 0;
  function tick() {
    if (ticking) return;
    ticking = true;
    try {
      if (!isMapRoute()) {
        var btn = document.getElementById("mi-map-toggle");
        if (btn) btn.hidden = true;
        document.documentElement.classList.remove(
          "mi-map-expanded",
          "mi-map-collapsed",
          "mi-map-detail-open",
          "mi-filters-open"
        );
        return;
      }
      if (!tag()) return;
      ensureToggle();
      applyClasses();
      positionToggle();
    } finally {
      ticking = false;
    }
  }

  function start() {
    tick();
    document.addEventListener(
      "click",
      function (e) {
        var t = e.target && e.target.closest && e.target.closest("button");
        if (!t || textOf(t) !== "Filters") return;
        if (!t.closest('[data-mi="pills"], [data-mi="toolbar"]')) return;
        if (!document.documentElement.classList.contains("mi-map-expanded")) return;
        if (window.innerWidth < 1024) return;
        var left = document.querySelector('[data-mi="left-rail"]');
        if (left) {
          e.preventDefault();
          e.stopPropagation();
          if (e.stopImmediatePropagation) e.stopImmediatePropagation();
          document.documentElement.classList.toggle("mi-filters-open");
        } else {
          document.documentElement.classList.add("mi-filters-open");
        }
      },
      true
    );
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", function () {
      positionToggle();
    });
    window.addEventListener("scroll", positionToggle, true);
    var mo = new MutationObserver(function () {
      if (ticking) return;
      clearTimeout(tickTimer);
      tickTimer = setTimeout(tick, 50);
    });
    mo.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
