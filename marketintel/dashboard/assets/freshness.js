/* Market Intel — freshness + Unleashed reservations helper.
   Prefers Intel Snatcher's freshness*.json when present and well-formed;
   otherwise computes from enrollment_log.json + site observation weeks.
   Does not invent enrollment or Est.$; unknown stays null. */
(function (root) {
  'use strict';

  var TZ = 'America/Chicago';
  var RESERVATION_PLATFORMS = { unleashed: true };
  var RESERVATION_BRANDS = {
    'the little gym': true,
    'urban air': true,
    'premier martial arts': true,
    'snapology': true
  };
  var FRESHNESS_URLS = [
    'data/freshness.json',
    'data/freshness_log.json',
    'data/platform_freshness.json',
    'data/freshness_platforms.json',
    '../data/wave2/freshness.json',
    '../data/wave2/freshness_log.json'
  ];
  var LOG_URL = 'data/enrollment_log.json';
  var TRENDS_URL = 'data/enrollment_trends.json';

  function esc(t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function todayISO(d) {
    d = d || new Date();
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit'
    }).format(d);
  }
  function parseISO(iso) {
    if (!iso) return null;
    var s = String(iso).slice(0, 10);
    var p = s.split('-');
    if (p.length < 3) return null;
    var y = +p[0], m = +p[1], d = +p[2];
    if (!y || !m || !d) return null;
    return { y: y, m: m, d: d, iso: s };
  }
  function addDays(iso, n) {
    var p = parseISO(iso);
    if (!p) return null;
    var dt = new Date(Date.UTC(p.y, p.m - 1, p.d + n));
    return dt.toISOString().slice(0, 10);
  }
  function mondayOf(iso) {
    var p = parseISO(iso);
    if (!p) return null;
    var dt = new Date(Date.UTC(p.y, p.m - 1, p.d));
    var dow = dt.getUTCDay();
    var diff = dow === 0 ? 6 : dow - 1;
    dt.setUTCDate(dt.getUTCDate() - diff);
    return dt.toISOString().slice(0, 10);
  }
  function daysBetween(a, b) {
    var pa = parseISO(a), pb = parseISO(b);
    if (!pa || !pb) return null;
    var da = Date.UTC(pa.y, pa.m - 1, pa.d);
    var db = Date.UTC(pb.y, pb.m - 1, pb.d);
    return Math.round((db - da) / 86400000);
  }
  function fmtDate(iso) {
    var p = parseISO(iso);
    if (!p) return iso || '—';
    var dt = new Date(Date.UTC(p.y, p.m - 1, p.d));
    return dt.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
  }
  function fmtWeek(start, end) {
    if (start && end) return fmtDate(start).replace(/, \d{4}$/, '') + '–' + fmtDate(end);
    return fmtDate(end || start);
  }

  function isReservationPlatform(platform) {
    return !!RESERVATION_PLATFORMS[String(platform || '').toLowerCase()];
  }
  function isReservationBrand(name, platform) {
    if (isReservationPlatform(platform)) return true;
    return !!RESERVATION_BRANDS[String(name || '').trim().toLowerCase()];
  }
  function metricLabel(platform, brand) {
    return isReservationBrand(brand, platform) ? 'Weekly class reservations' : 'Enrolled';
  }
  function metricNote(platform, brand, weekStart, weekEnd) {
    if (!isReservationBrand(brand, platform)) return '';
    var w = (weekStart || weekEnd) ? ' Week of ' + fmtWeek(weekStart, weekEnd) + '.' : '';
    return 'Seat reservations across class occurrences in one calendar week, not unique kids. A kid in two classes counts twice.' + w;
  }
  function isKnownEnrolled(s) {
    if (!s) return false;
    var e = s.enrolled;
    if (e == null || e === '' || isNaN(+e)) return false;
    if (+e === 0 && !s.capacity) return false;
    return true;
  }
  /* Unleashed sites with no class/reservation data (the 69 Little Gym
     sites, Urban Air placeholders, etc.) stay blank — never 0. */
  function isKnownReservation(s) {
    if (!s) return false;
    if (!isReservationBrand(s.brand, s.platform)) return isKnownEnrolled(s);
    var e = s.enrolled;
    if (e == null || e === '' || isNaN(+e)) return false;
    // n_classes===0 (or 0/0 placeholders) are unknown, never 0.
    // A site with published classes and 0 reservations is a real zero.
    var nClass = s.n_classes;
    if (+e === 0 && (nClass == null || +nClass === 0) && !(+s.capacity > 0 && +nClass > 0)) {
      if (nClass == null || +nClass === 0) return false;
    }
    if (+e === 0 && (nClass == null || +nClass === 0)) return false;
    return true;
  }
  function formatSiteMetric(s) {
    if (isReservationBrand(s && s.brand, s && s.platform)) {
      return isKnownReservation(s) ? +s.enrolled : null;
    }
    if (s && s.enrolled != null && s.enrolled !== '' && !isNaN(+s.enrolled)) return +s.enrolled;
    return null;
  }
  function siteWeekEnd(s) {
    if (!s) return null;
    return s.observation_week_end || s.obs_week_end || s.week_end || null;
  }
  function siteWeekStart(s) {
    if (!s) return null;
    return s.observation_week_start || s.obs_week_start || s.week_start || null;
  }

  function cutoffDates(today) {
    var mon = mondayOf(today);
    var lastMon = addDays(mon, -7);
    return {
      today: today,
      currentMonday: mon,
      lastCompletedMonday: lastMon,
      lastCompletedSunday: addDays(lastMon, 6),
      currentSunday: addDays(mon, 6),
      freshCutoff: lastMon
    };
  }

  function statusFromWeek(weekEnd, weekStart, today) {
    var cut = cutoffDates(today);
    if (!weekEnd) {
      return {
        state: 'unknown',
        weekStart: weekStart || null,
        weekEnd: null,
        daysOld: null,
        fresh: false,
        label: 'No observation week',
        short: 'No week',
        since: null
      };
    }
    var daysOld = daysBetween(weekEnd, cut.today);
    var fresh = weekEnd >= cut.freshCutoff;
    var since = fmtWeek(weekStart, weekEnd);
    if (fresh) {
      return {
        state: 'fresh',
        weekStart: weekStart || null,
        weekEnd: weekEnd,
        daysOld: daysOld,
        fresh: true,
        label: 'Refreshed · week of ' + since,
        short: 'Fresh',
        since: since
      };
    }
    var tone = (daysOld != null && daysOld <= 21) ? 'amber' : 'red';
    var stalePhrase = (daysOld != null ? daysOld + ' days old' : 'Stale') +
      ' / not refreshed since ' + fmtDate(weekEnd);
    return {
      state: tone === 'red' ? 'stale-red' : 'stale-amber',
      weekStart: weekStart || null,
      weekEnd: weekEnd,
      daysOld: daysOld,
      fresh: false,
      label: stalePhrase,
      short: (daysOld != null ? daysOld + 'd stale' : 'Stale'),
      since: since
    };
  }

  function chipHtml(status, opts) {
    opts = opts || {};
    if (!status || status.state === 'none') return '';
    var cls = 'fresh-chip';
    if (status.state === 'stale-red') cls += ' stale-red';
    else if (status.state === 'stale-amber' || status.state === 'partial') cls += (status.state === 'partial' ? ' partial' : ' stale-amber');
    else if (status.state === 'fresh') cls += ' fresh';
    else cls += ' unknown';
    var text = opts.compact ? (status.short || status.label) : (status.label || status.short);
    if (!text) return '';
    return '<span class="' + cls + '" title="' + esc(status.label || text) + '">' + esc(text) + '</span>';
  }

  function sparklineHtml(points, opts) {
    opts = opts || {};
    var pts = (points || []).filter(function (p) { return p && p.v != null && !isNaN(+p.v); })
      .slice()
      .sort(function (a, b) { return String(a.t).localeCompare(String(b.t)); });
    if (!pts.length) return '';
    var fmt = opts.fmt || function (n) {
      return (n == null || isNaN(+n)) ? '—' : Number(n).toLocaleString('en-US');
    };
    var W = opts.width || 120, H = opts.height || 36, pad = 4;
    var vals = pts.map(function (p) { return +p.v; });
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    if (lo === hi) { lo = lo * 0.95; hi = hi * 1.05 || 1; }
    function xAt(i) {
      return pad + (pts.length === 1 ? (W - pad * 2) / 2 : i * (W - pad * 2) / (pts.length - 1));
    }
    function yAt(v) {
      return pad + (H - pad * 2) * (1 - (v - lo) / (hi - lo || 1));
    }
    var circles = pts.map(function (p, i) {
      return '<circle cx="' + xAt(i).toFixed(1) + '" cy="' + yAt(+p.v).toFixed(1) +
        '" r="3" fill="#2b6cb0"><title>' + esc((p.t || '') + ': ' + fmt(p.v)) + '</title></circle>';
    }).join('');
    var line = '';
    if (pts.length >= 2) {
      line = '<polyline fill="none" stroke="#2b6cb0" stroke-width="1.75" points="' +
        pts.map(function (p, i) { return xAt(i).toFixed(1) + ',' + yAt(+p.v).toFixed(1); }).join(' ') +
        '"/>';
    }
    var cap, aria;
    if (pts.length >= 2) {
      var gapDays = 0;
      for (var gi = 1; gi < pts.length; gi++) {
        var g = daysBetween(pts[gi - 1].t, pts[gi].t);
        if (g && g > gapDays) gapDays = g;
      }
      var irregular = gapDays > 10;
      cap = '<span class="mi-spark-cap"><strong>Trend</strong> · ' + pts.length + ' points';
      if (irregular) {
        cap += ' · ' + esc(pts[0].t || '') + ' to ' + esc(pts[pts.length - 1].t || '') +
          ' (not a weekly series — ' + gapDays + ' days between observations)';
      } else {
        cap += ' · ' + pts.length + ' weeks';
      }
      cap += '</span>';
      aria = irregular
        ? 'Trend, ' + pts.length + ' points, not a weekly series'
        : 'Enrollment trend, ' + pts.length + ' weeks';
    } else {
      cap = '<span class="mi-spark-cap"><strong>First data point</strong> · ' + esc(pts[0].t || '') + '</span>';
      aria = 'First data point';
    }
    return '<div class="mi-spark">' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="' + esc(aria) + '">' +
      line + circles + '</svg>' + cap + '</div>';
  }

  function dashboardBase() {
    if (root.MI_DASHBOARD_BASE) return root.MI_DASHBOARD_BASE;
    if (typeof document !== 'undefined') {
      var scripts = document.getElementsByTagName('script');
      for (var i = 0; i < scripts.length; i++) {
        var src = scripts[i].getAttribute('src') || scripts[i].src || '';
        var m = src.match(/^(.*\/)assets\/freshness\.js/i);
        if (m) return m[1];
      }
    }
    return '';
  }
  function resolveUrl(url) {
    if (!url) return url;
    if (/^https?:/i.test(url) || (url.charAt(0) === '/' && url.indexOf('../') === -1)) return url;
    var b = dashboardBase();
    if (!b) return url;
    return b + url;
  }
  async function loadJson(url) {
    try {
      var r = await fetch(resolveUrl(url), { cache: 'no-cache' });
      if (!r.ok) return null;
      return await r.json();
    } catch (e) {
      return null;
    }
  }

  function looksLikeFreshness(doc) {
    if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return false;
    if (doc.platforms || doc.brands || doc.stale_alert || doc.stale_platforms || doc.stale_brands ||
        doc.not_refreshed_platforms || doc.items || doc.freshness) return true;
    if (doc.schema && /fresh/i.test(String(doc.schema))) return true;
    // dict keyed by platform names with last_refreshed / status / stale
    var keys = Object.keys(doc);
    if (!keys.length) return false;
    var sample = doc[keys[0]];
    if (sample && typeof sample === 'object' && !Array.isArray(sample) &&
        ('status' in sample || 'stale' in sample || 'last_refreshed' in sample ||
         'last_refresh' in sample || 'obs_week_end' in sample || 'days_old' in sample)) {
      return true;
    }
    return false;
  }

  function platKey(s) { return String(s || '').toLowerCase().trim(); }
  function brandKey(s) { return String(s || '').trim().toLowerCase(); }

  function coerceEntry(raw, nameHint) {
    if (raw == null) return null;
    if (typeof raw === 'string') {
      return { name: nameHint || raw, stale: /stale|not.?refresh/i.test(raw), raw: raw };
    }
    if (typeof raw !== 'object') return null;
    var name = raw.platform || raw.brand || raw.name || raw.id || nameHint || null;
    var lr = raw.last_refreshed_observation_week || raw.observation_week || raw.obs_week || null;
    var weekEnd = raw.obs_week_end || raw.observation_week_end || raw.week_end ||
      (lr && (lr.week_end || lr.end)) ||
      raw.last_refreshed || raw.last_refresh || raw.as_of || raw.refreshed_through || raw.date || null;
    if (weekEnd && typeof weekEnd === 'object') weekEnd = weekEnd.week_end || weekEnd.end || weekEnd.date || null;
    if (weekEnd) weekEnd = String(weekEnd).slice(0, 10);
    var weekStart = raw.obs_week_start || raw.observation_week_start || raw.week_start ||
      (lr && (lr.week_start || lr.start)) || null;
    if (weekStart && typeof weekStart === 'object') weekStart = weekStart.week_start || weekStart.start || null;
    var staleFlag = raw.stale;
    if (staleFlag == null && raw.status != null) {
      var st = String(raw.status).toLowerCase();
      staleFlag = st === 'stale' || st === 'not_refreshed' || st === 'not-refreshed' || st === 'outdated';
      if (st === 'fresh' || st === 'ok' || st === 'current' || st === 'refreshed') staleFlag = false;
    }
    if (staleFlag == null && raw.refreshed != null) {
      staleFlag = raw.refreshed === false || raw.refreshed === 'no' || raw.refreshed === 0;
    }
    return {
      name: name,
      platform: raw.platform || (nameHint && !raw.brand ? nameHint : null),
      brand: raw.brand || raw.brand_name || (raw.brand_id != null ? String(raw.brand_id) : null),
      weekEnd: weekEnd,
      weekStart: weekStart,
      staleFlag: staleFlag,
      raw: raw
    };
  }

  function parseFreshnessFile(doc) {
    var platforms = {};
    var brands = {};
    var list = [];
    function addPlat(entry) {
      if (!entry || !entry.name && !entry.platform) return;
      var k = platKey(entry.platform || entry.name);
      platforms[k] = entry;
      list.push(entry);
    }
    function addBrand(entry) {
      if (!entry) return;
      var k = brandKey(entry.brand || entry.name);
      if (k) brands[k] = entry;
      if (entry.brand || entry.name) list.push(entry);
    }
    var root = doc.freshness && typeof doc.freshness === 'object' ? doc.freshness : doc;
    var platSrc = root.platforms || root.platform || root.by_platform;
    if (Array.isArray(platSrc)) platSrc.forEach(function (x) { addPlat(coerceEntry(x)); });
    else if (platSrc && typeof platSrc === 'object') {
      Object.keys(platSrc).forEach(function (k) { addPlat(coerceEntry(platSrc[k], k)); });
    }
    var brandSrc = root.brands || root.brand || root.by_brand;
    if (Array.isArray(brandSrc)) brandSrc.forEach(function (x) { addBrand(coerceEntry(x)); });
    else if (brandSrc && typeof brandSrc === 'object') {
      Object.keys(brandSrc).forEach(function (k) { addBrand(coerceEntry(brandSrc[k], k)); });
    }
    (root.stale_platforms || root.not_refreshed_platforms || []).forEach(function (x) {
      var e = coerceEntry(typeof x === 'string' ? { platform: x, stale: true } : x);
      if (e) { e.staleFlag = true; addPlat(e); }
    });
    (root.stale_brands || []).forEach(function (x) {
      var e = coerceEntry(typeof x === 'string' ? { brand: x, stale: true } : x);
      if (e) { e.staleFlag = true; addBrand(e); }
    });
    (root.items || root.rows || []).forEach(function (x) {
      var e = coerceEntry(x);
      if (!e) return;
      if (e.brand && !e.platform) addBrand(e);
      else addPlat(e);
    });
    if (!Object.keys(platforms).length && !Object.keys(brands).length) {
      // maybe the doc itself is a platform dict
      Object.keys(root).forEach(function (k) {
        if (/^(schema|as_of|generated|window|notes?|meta|source)$/i.test(k)) return;
        var v = root[k];
        if (v && typeof v === 'object' && !Array.isArray(v)) addPlat(coerceEntry(v, k));
      });
    }
    var staleAlert = root.stale_alert || doc.stale_alert || null;
    if (staleAlert && Array.isArray(staleAlert.brands)) {
      staleAlert.brands.forEach(function (x) {
        var e = coerceEntry(x);
        if (e) { e.staleFlag = x.stale != null ? !!x.stale : true; addBrand(e); }
      });
    }
    if (staleAlert && Array.isArray(staleAlert.platforms)) {
      staleAlert.platforms.forEach(function (x) {
        var e = coerceEntry(x);
        if (e) { e.staleFlag = x.stale != null ? !!x.stale : true; addPlat(e); }
      });
    }
    if (!Object.keys(platforms).length && !Object.keys(brands).length && !staleAlert) return null;
    return {
      platforms: platforms,
      brands: brands,
      staleAlert: staleAlert,
      asOf: root.as_of || root.generated || root.date || doc.as_of || null,
      windowDays: root.window_days || root.stale_after_days || root.window || 7
    };
  }

  var state = {
    ready: false,
    source: 'uninitialized',
    sourceUrl: null,
    today: todayISO(),
    cutoff: null,
    log: null,
    freshnessDoc: null,
    parsedFile: null,
    trends: null,
    unknownByDesign: {},
    notRefreshedLog: {},
    refreshedLog: {},
    platformWeek: {},
    brandWeek: {}
  };

  function applyLog(log) {
    state.log = log;
    var lastDate = (log.dates || []).slice().sort().pop();
    var rows = (log.rows || []).filter(function (r) { return r.date === lastDate && r.platform !== 'ALL'; });
    if (!rows.length && log.rows && log.rows.length) {
      lastDate = log.rows[log.rows.length - 1].date;
      rows = log.rows.filter(function (r) { return r.date === lastDate && r.platform !== 'ALL'; });
    }
    (log.unknown_by_design || []).forEach(function (p) { state.unknownByDesign[platKey(p)] = true; });
    if (log.not_refreshed && typeof log.not_refreshed === 'object') {
      Object.keys(log.not_refreshed).forEach(function (p) {
        state.notRefreshedLog[platKey(p)] = log.not_refreshed[p];
      });
    }
    (log.refreshed_platforms || []).forEach(function (p) { state.refreshedLog[platKey(p)] = true; });
    rows.forEach(function (r) {
      var k = platKey(r.platform);
      state.platformWeek[k] = {
        weekStart: r.obs_week_start,
        weekEnd: r.obs_week_end,
        refreshed: r.refreshed_platform,
        enrolled_total: r.enrolled_total,
        enrolled_total_fresh: r.enrolled_total_fresh,
        sites_known: r.sites_known,
        sites_known_fresh: r.sites_known_fresh,
        note: r.note
      };
      // If the log week is the pull week (not the data week) and platform wasn't
      // refreshed, don't treat obs_week_end as a freshness date — later code
      // uses site stamps / not_refreshed instead.
    });
    state.lastLogDate = lastDate;
  }

  function statusForPlatform(platform, siteList) {
    var k = platKey(platform);
    if (!k) return null;
    if (state.unknownByDesign[k]) {
      return {
        state: 'unknown',
        fresh: false,
        label: 'No enrollment published',
        short: 'No enroll',
        unknownByDesign: true,
        daysOld: null,
        weekEnd: null
      };
    }
    var fileEntry = state.parsedFile && (state.parsedFile.platforms[k] || state.parsedFile.platforms[platform]);
    if (fileEntry) {
      var st = statusFromWeek(fileEntry.weekEnd, fileEntry.weekStart, state.today);
      if (fileEntry.staleFlag === true && st.fresh) {
        st = statusFromWeek(fileEntry.weekEnd || addDays(state.cutoff.freshCutoff, -1), fileEntry.weekStart, state.today);
        if (st.fresh) {
          st = {
            state: 'stale-amber',
            fresh: false,
            label: 'Not refreshed in the last ' + (state.parsedFile.windowDays || 7) + ' days',
            short: 'Stale',
            weekEnd: fileEntry.weekEnd,
            weekStart: fileEntry.weekStart,
            daysOld: fileEntry.weekEnd ? daysBetween(fileEntry.weekEnd, state.today) : null,
            since: fileEntry.weekEnd ? fmtDate(fileEntry.weekEnd) : null
          };
        }
      }
      if (fileEntry.staleFlag === false && !st.fresh && !fileEntry.weekEnd) {
        st = statusFromWeek(state.cutoff.currentMonday, state.cutoff.currentMonday, state.today);
      }
      st.source = 'freshness-file';
      return st;
    }

    // Fallback: site stamps (true observation week) beat the enrollment_log
    // obs_week_* which is the pull week even for un-refreshed platforms.
    if (siteList && siteList.length) {
      var known = siteList.filter(isKnownEnrolled);
      if (known.length) {
        var staleSites = 0, freshSites = 0;
        var oldest = null, oldestStart = null;
        known.forEach(function (s) {
          var we = siteWeekEnd(s);
          var st = statusFromWeek(we, siteWeekStart(s), state.today);
          if (st.fresh) freshSites++;
          else {
            staleSites++;
            if (we && (!oldest || we < oldest)) {
              oldest = we;
              oldestStart = siteWeekStart(s);
            }
          }
        });
        if (staleSites && !freshSites) {
          var allStale = statusFromWeek(oldest, oldestStart, state.today);
          allStale.staleSites = staleSites;
          allStale.source = 'obs_week_end';
          return allStale;
        }
        if (staleSites && freshSites) {
          var partial = statusFromWeek(oldest, oldestStart, state.today);
          partial.state = 'partial';
          partial.fresh = false;
          partial.staleSites = staleSites;
          partial.freshSites = freshSites;
          partial.label = staleSites + ' site' + (staleSites === 1 ? '' : 's') + ' stale / not refreshed since ' + fmtDate(oldest);
          partial.short = staleSites + ' stale';
          partial.source = 'obs_week_end';
          return partial;
        }
        var allFresh = statusFromWeek(siteWeekEnd(known[0]), siteWeekStart(known[0]), state.today);
        allFresh.source = 'obs_week_end';
        return allFresh;
      }
    }

    if (state.notRefreshedLog[k]) {
      // Log says not refreshed. Do not invent a week date — use observation
      // weeks already derived from site stamps (enrollment_trends.json).
      // enrollment_log obs_week_* for these rows is the pull week, not the data week.
      var hint = state.notRefreshedLog[k];
      var pts = seriesFor('platform', k);
      var we = pts.length ? pts[pts.length - 1].t : null;
      var ws = null;
      if (pts.length && state.trends && state.trends.platforms && state.trends.platforms[k]) {
        var rec = state.trends.platforms[k].points || [];
        var last = rec.length ? rec[rec.length - 1] : null;
        if (last) { we = last.week_end || we; ws = last.week_start || null; }
      }
      var st2;
      if (we) {
        st2 = statusFromWeek(we, ws, state.today);
      } else {
        st2 = {
          state: 'stale-red',
          fresh: false,
          label: hint ? String(hint) : 'Not refreshed',
          short: 'Not refreshed',
          daysOld: null,
          weekEnd: null
        };
      }
      st2.source = we ? 'enrollment_trends' : 'enrollment_log';
      return st2;
    }
    if (state.refreshedLog[k]) {
      var st3 = statusFromWeek(state.cutoff.currentMonday, state.cutoff.currentMonday, state.today);
      st3.source = 'enrollment_log';
      return st3;
    }
    return null;
  }

  function statusForBrand(brand, platform, siteList) {
    var k = brandKey(brand);
    var fileEntry = state.parsedFile && k && state.parsedFile.brands[k];
    if (fileEntry) {
      var st = statusFromWeek(fileEntry.weekEnd, fileEntry.weekStart, state.today);
      if (fileEntry.staleFlag === true && st.fresh) {
        st = {
          state: 'stale-amber',
          fresh: false,
          label: 'Not refreshed in the last ' + (state.parsedFile.windowDays || 7) + ' days',
          short: 'Stale',
          weekEnd: fileEntry.weekEnd,
          daysOld: fileEntry.weekEnd ? daysBetween(fileEntry.weekEnd, state.today) : null
        };
      }
      st.source = 'freshness-file';
      return st;
    }
    if (siteList && siteList.length) return statusForPlatform(platform, siteList);
    return statusForPlatform(platform, null);
  }

  function statusForSite(site) {
    if (!site) return null;
    var plat = site.platform;
    if (state.unknownByDesign[platKey(plat)] && !isKnownEnrolled(site)) {
      return {
        state: 'unknown',
        fresh: false,
        unknownByDesign: true,
        label: 'No enrollment published',
        short: 'No enroll',
        daysOld: null
      };
    }
    if (!isKnownEnrolled(site) && !siteWeekEnd(site)) return null;
    return statusFromWeek(siteWeekEnd(site), siteWeekStart(site), state.today);
  }

  function platformsNeedingRefresh(platformSiteMap) {
    var names = [];
    var seen = {};
    function consider(p, sites) {
      var k = platKey(p);
      if (!k || seen[k] || k === 'all') return;
      seen[k] = true;
      if (state.unknownByDesign[k]) return;
      var st = statusForPlatform(p, sites);
      if (!st) return;
      if (st.fresh || st.state === 'unknown' || st.state === 'partial') return;
      names.push({
        platform: p,
        status: st
      });
    }
    if (platformSiteMap) {
      Object.keys(platformSiteMap).forEach(function (p) { consider(p, platformSiteMap[p]); });
    }
    Object.keys(state.notRefreshedLog).forEach(function (p) {
      if (!platformSiteMap || platformSiteMap[p]) consider(p, platformSiteMap && platformSiteMap[p]);
    });
    if (state.parsedFile) {
      Object.keys(state.parsedFile.platforms).forEach(function (p) {
        consider(p, platformSiteMap && platformSiteMap[p]);
      });
    }
    names.sort(function (a, b) {
      return (b.status.daysOld || 0) - (a.status.daysOld || 0) || String(a.platform).localeCompare(b.platform);
    });
    return names;
  }


  function staleBrandsList() {
    var alert = state.parsedFile && state.parsedFile.staleAlert;
    var list = [];
    if (alert && Array.isArray(alert.brands) && alert.brands.length) {
      list = alert.brands.slice();
    } else if (state.parsedFile && state.parsedFile.brands) {
      Object.keys(state.parsedFile.brands).forEach(function (k) {
        var e = state.parsedFile.brands[k];
        if (e && e.staleFlag) list.push(e.raw || e);
      });
    }
    return list;
  }

  function staleBrandsHtml() {
    var brands = staleBrandsList();
    if (!brands.length) return '';
    var byPlat = {};
    brands.forEach(function (b) {
      var p = (b.platform || 'other');
      (byPlat[p] = byPlat[p] || []).push(b);
    });
    var platOrder = Object.keys(byPlat).sort(function (a, b) { return byPlat[b].length - byPlat[a].length; });
    var groups = platOrder.map(function (p) {
      var rows = byPlat[p].map(function (b) {
        var week = (b.last_refreshed_observation_week && b.last_refreshed_observation_week.week_end) ||
          b.week_end || b.weekEnd || '';
        var age = b.age_days != null ? b.age_days + 'd' : '';
        return '<li><span class="stale-brand-name">' + esc(b.brand || b.name || '') + '</span>' +
          (week ? ' <span class="dim">week ending ' + esc(String(week).slice(0, 10)) + '</span>' : '') +
          (age ? ' <span class="dim">' + esc(String(age)) + '</span>' : '') + '</li>';
      }).join('');
      return '<div class="stale-brand-group"><h4>' + esc(p) + ' · ' + byPlat[p].length + '</h4><ul>' + rows + '</ul></div>';
    }).join('');
    var n = brands.length;
    return '<details class="stale-brands-drill">' +
      '<summary>' + n + ' brand' + (n === 1 ? '' : 's') + ' kept older stamps</summary>' +
      '<p class="sub">These brands still carry an observation week older than 7 days. Their platforms were refreshed; leftover sites kept the prior value and stamp. They are not listed in the platform refresh banner.</p>' +
      groups + '</details>';
  }

  function bannerHtml(need, platLabel) {
    if (!need || !need.length) return '';
    platLabel = platLabel || {};
    var n = need.length;
    var head = n + ' platform' + (n === 1 ? '' : 's') + ' need' + (n === 1 ? 's' : '') + ' refresh';
    var items = need.map(function (x) {
      var label = platLabel[x.platform] || x.platform;
      return '<li>' + chipHtml(x.status, { compact: false }) +
        ' <strong>' + esc(label) + '</strong></li>';
    }).join('');
    return '<div class="fresh-banner" role="status">' +
      '<div><strong>' + esc(head) + '</strong>' +
      '<ul class="fresh-banner-list">' + items + '</ul></div></div>';
  }

  function sumMetric(list, opts) {
    opts = opts || {};
    var wantRes = !!opts.reservations;
    var sum = 0, known = 0;
    (list || []).forEach(function (s) {
      var isRes = isReservationPlatform(s.platform) || isReservationBrand(s.brand, s.platform);
      if (wantRes) {
        if (!isRes || !isKnownReservation(s)) return;
      } else {
        if (isRes || !isKnownEnrolled(s)) return;
      }
      sum += +s.enrolled;
      known++;
    });
    return known ? sum : null;
  }

  function seriesFor(kind, key) {
    if (!state.trends || key == null || key === "") return [];
    var aliases = {
      metro: ["metros_enrolled", "metros", "metro"],
      metros_enrolled: ["metros_enrolled", "metros"],
      metro_reservations: ["metros_reservations"],
      metros_reservations: ["metros_reservations"],
      brand: ["brands", "brand"],
      platform: ["platforms", "platform"],
      site: ["sites", "site"]
    };
    var names = aliases[kind] || [kind, kind + "s"];
    var bucket = null;
    for (var i = 0; i < names.length; i++) {
      if (state.trends[names[i]]) { bucket = state.trends[names[i]]; break; }
    }
    if (!bucket) return [];
    var candidates = [];
    function addCand(rec) { if (rec && candidates.indexOf(rec) < 0) candidates.push(rec); }
    addCand(bucket[key]);
    addCand(bucket[String(key)]);
    addCand(bucket[String(key).toLowerCase()]);
    if (kind === "brand" || kind === "brands") {
      var lk = String(key).toLowerCase();
      var ks = Object.keys(bucket);
      for (var j = 0; j < ks.length; j++) {
        var rec = bucket[ks[j]];
        if (!rec) continue;
        if (String(ks[j]) === String(key) || String(ks[j]).toLowerCase() === lk) addCand(rec);
        if (rec.brand && String(rec.brand).toLowerCase() === lk) addCand(rec);
        if (rec.id != null && String(rec.id) === String(key)) addCand(rec);
        if (rec.brand_id != null && String(rec.brand_id) === String(key)) addCand(rec);
      }
      // Prefer the id-keyed history (usually the longest series) over a name stub.
      candidates.sort(function (a, b) {
        var na = ((a.points || a).length) || 0, nb = ((b.points || b).length) || 0;
        return nb - na;
      });
    }
    var row = candidates[0];
    if (!row) return [];
    var pts = row.points || row;
    if (!Array.isArray(pts)) return [];
    return pts.map(function (p) {
      return {
        t: p.week_end || p.weekEnd || p.date || p.t,
        v: p.enrolled != null ? p.enrolled : (p.reservations != null ? p.reservations : p.v),
        n: p.n
      };
    });
  }

  async function discoverExtraFreshnessUrls() {
    // If a pull folder later contains freshness*.json and is served, we only
    // try well-known names (no directory listing). Extra candidates can be
    // advertised via window.MI_FRESHNESS_URLS.
    var extra = root.MI_FRESHNESS_URLS;
    return Array.isArray(extra) ? extra : [];
  }

  async function init() {
    if (state.ready && state._initP) return state._initP;
    state._initP = (async function () {
      state.today = todayISO();
      state.cutoff = cutoffDates(state.today);
      var log = await loadJson(LOG_URL);
      if (log && Array.isArray(log.rows)) applyLog(log);

      var urls = FRESHNESS_URLS.concat(await discoverExtraFreshnessUrls());
      var usedFile = false;
      for (var i = 0; i < urls.length; i++) {
        var doc = await loadJson(urls[i]);
        if (!doc || !looksLikeFreshness(doc)) continue;
        var parsed = parseFreshnessFile(doc);
        if (!parsed) continue;
        state.freshnessDoc = doc;
        state.parsedFile = parsed;
        state.source = 'freshness-file';
        state.sourceUrl = urls[i];
        usedFile = true;
        break;
      }
      if (!usedFile) {
        state.source = 'obs_week_end+enrollment_log';
        state.sourceUrl = log ? LOG_URL : null;
      }
      state.trends = await loadJson(TRENDS_URL);
      state.ready = true;
      return state;
    })();
    return state._initP;
  }

  var api = {
    init: init,
    todayISO: todayISO,
    fmtDate: fmtDate,
    fmtWeek: fmtWeek,
    esc: esc,
    isReservationPlatform: isReservationPlatform,
    isReservationBrand: isReservationBrand,
    metricLabel: metricLabel,
    metricNote: metricNote,
    isKnownEnrolled: isKnownEnrolled,
    isKnownReservation: isKnownReservation,
    formatSiteMetric: formatSiteMetric,
    siteWeekEnd: siteWeekEnd,
    siteWeekStart: siteWeekStart,
    statusFromWeek: statusFromWeek,
    statusForPlatform: statusForPlatform,
    statusForBrand: statusForBrand,
    statusForSite: statusForSite,
    platformsNeedingRefresh: platformsNeedingRefresh,
    chipHtml: chipHtml,
    bannerHtml: bannerHtml,
    staleBrandsHtml: staleBrandsHtml,
    staleBrandsList: staleBrandsList,
    sparklineHtml: sparklineHtml,
    sumEnrolled: function (list) { return sumMetric(list, { reservations: false }); },
    sumReservations: function (list) { return sumMetric(list, { reservations: true }); },
    seriesFor: seriesFor,
    getState: function () { return state; },
    platLabel: {
      unleashed: 'Unleashed', iclasspro: 'iClassPro', jackrabbit: 'Jackrabbit',
      pike13: 'Pike13', teamunify: 'TeamUnify', daxko: 'Daxko',
      activenet: 'ActiveNet', sportsengine: 'SportsEngine', mygym: 'My Gym',
      web_discovery: 'Web', leadconnector: 'LeadConnector'
    }
  };
  root.MIFreshness = api;
})(typeof window !== 'undefined' ? window : this);
