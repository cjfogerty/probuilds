#!/usr/bin/env python3
"""Rebuild the dashboard after an enrollment-refresh fold (sites_unified_v2.json already folded).

    python3 scripts/finalize_enrollment_refresh.py --as-of 2026-11-25 --week 2026-11-23 2026-11-29 \
        --wave-note "..." [--root .]

Steps (same pipeline as the 2026-10-10 refresh, now one script):
  1. stamp data/wave2/BUILD_STAMP.json (as_of, observation_week, coverage block computed from the
     folded sites file: known = enrolled non-null AND not a 0-enrolled/0-capacity placeholder)
  2. scripts/build_dashboard_data.py  -> dashboard/data/sites.js and sites.json, both the
     wrapped Hub shape {meta, snapshots:[{as_of, week_start, week_end, sites}]}.
     The map SPA's b1f8889 loader unwraps this (Array.isArray(t) ? t : snapshots[last].sites).
  3. scripts/build_markets.py         -> markets.js, sites_geo.js, build_report.json
  4. post-process: brands (one per brand_id; null brand_id -> "platform:name"), brands.json,
     sites.js / sites.json meta (brands, n_brands, coverage, observation_week, enrollment_refresh),
     markets.js/markets.json meta, meta.json, metros.json, trade-areas.json; copies
     sites.js -> data/wave2/sites.js and brands.json -> data/wave2/brands.json
  5. refresh BUILD_STAMP brand/market/trade-area counts.
  6. verify sites.json is still the wrapped snapshot shape. Optional --verify-map runs a
     headless Chrome check of the Houston Heights 10-mile view when SPA files are available.

Rules: unknown enrollment stays null (brand/metro level too); Est.$ only where a site already had
one (no invention); no swim. Does not touch history snapshots or earlier pulls.
sites.json stays wrapped like sites.js (do not flatten — b1f8889 already reads both shapes).
"""
import argparse, collections, json, shutil, statistics, subprocess, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_markets import est_excluded, check_est_source_files  # noqa: E402

ROOT0 = Path(__file__).resolve().parents[1]
NULL_BY_DESIGN = ["mygym", "sportsengine", "web_discovery", "leadconnector"]
REFRESHED = ["iclasspro", "jackrabbit", "pike13", "teamunify", "daxko", "activenet", "unleashed"]
DEFINITION = ("known = enrolled non-null AND not a 0-enrolled/0-capacity placeholder; "
              "unknown (null) in denominator, never as 0")


def jsg(path):
    raw = Path(path).read_text(encoding="utf-8")
    # sites.js / wrapped sites.json start with { after any window.* assignment.
    return json.loads(raw[raw.index("{"):].rstrip().rstrip(";"))


def sites_rows(doc):
    """Return the site list from a flat array or the wrapped Hub/legacy shape.

    Accepts:
      - a list of site objects (SPA sites.json)
      - {snapshots:[{sites: [...]}]} (sites.js / pre-fix sites.json)
      - {sites: [...]}
    Monday's fold writes the wrapped shape but can still read a flat array.
    """
    if isinstance(doc, list):
        return doc
    if isinstance(doc, dict):
        snaps = doc.get("snapshots")
        if isinstance(snaps, list) and snaps and isinstance(snaps[0], dict):
            sites = snaps[0].get("sites")
            if isinstance(sites, list):
                return sites
        sites = doc.get("sites")
        if isinstance(sites, list):
            return sites
    raise TypeError(
        f"unrecognized sites payload ({type(doc).__name__}); "
        "expected a list or {snapshots:[{sites}]} / {sites}"
    )


def load_sites_rows(path):
    """Load site rows from sites.js (wrapped) or sites.json (flat or wrapped)."""
    path = Path(path)
    raw = path.read_text(encoding="utf-8")
    if path.suffix == ".js" or raw.lstrip().startswith("window."):
        raw = raw[raw.index("{"):].rstrip().rstrip(";")
    return sites_rows(json.loads(raw))


def write_js(path, var, obj):
    with open(path, "w", encoding="utf-8") as f:
        f.write(f"window.{var} = ")
        json.dump(obj, f, separators=(",", ":"), allow_nan=False)
        f.write(";\n")


def is_known(s):
    e = s.get("enrolled")
    return e is not None and not (e == 0 and not s.get("capacity"))


def coverage_block(sites):
    by = collections.OrderedDict()
    n_known = n_zero = n_null = 0
    for s in sites:
        b = by.setdefault(s["platform"], {"n_total": 0, "n_enrolled_known": 0})
        b["n_total"] += 1
        if is_known(s):
            b["n_enrolled_known"] += 1; n_known += 1
        elif s.get("enrolled") is None:
            n_null += 1
        else:
            n_zero += 1
    for b in by.values():
        b["pct_known"] = round(100.0 * b["n_enrolled_known"] / b["n_total"], 1)
    n = len(sites)
    return {"definition": DEFINITION, "n_known": n_known, "n_total": n,
            "pct_known": round(100.0 * n_known / n, 1), "n_unknown_null": n_null,
            "n_zero_placeholder": n_zero, "null_enroll_platforms": NULL_BY_DESIGN, "by_platform": by}


def brand_key(s):
    return s["brand_id"] if s.get("brand_id") is not None else f"{s.get('platform')}:{s.get('brand')}"


def mode(vals):
    c = collections.Counter(v for v in vals if v not in (None, ""))
    return c.most_common(1)[0][0] if c else None


def build_brands(sites):
    groups = collections.OrderedDict()
    for s in sites:
        groups.setdefault(brand_key(s), []).append(s)
    out = []
    for key, rows in groups.items():
        known = [s for s in rows if is_known(s)]
        caps = [s["capacity"] for s in known if s.get("capacity") is not None]
        # Unleashed-family brands (weekly class reservations) never carry Est.$ (null, never 0)
        ests = [s["est_annual_rev"] for s in rows
                if s.get("est_annual_rev") is not None and not est_excluded(s)]
        prices = [float(s["price_low"] if s.get("price_low") is not None else s["price_monthly_equiv"])
                  for s in rows if s.get("price_low") is not None or s.get("price_monthly_equiv") is not None]
        states = sorted({s["state"] for s in rows if s.get("state")})
        first = rows[0]
        mygym = first.get("platform") == "mygym"
        out.append({
            "id": first.get("brand_id"),   # unchanged for non-null; never invented
            "name": first["brand"], "color": first["color"],
            "revenue": not mygym,
            "note": "No public enrollment / Est.$ (directory / price-only)" if mygym else None,
            "platform": first.get("platform"),
            "sites": len(rows),
            "enrolled": sum(s["enrolled"] for s in known) if known else None,            # null = unknown, never 0
            "capacity": sum(caps) if caps else None,
            "est_annual_rev": round(sum(ests), 2) if ests else None,                    # null = no estimate, never 0
            "category": mode(s.get("category") for s in rows),
            "states": states, "n_states": len(states),
            "price_median": round(statistics.median(prices), 2) if prices else None,
            "n_sites_enrolled_known": len(known),
        })
    out.sort(key=lambda b: -b["sites"])     # biggest footprint first (stable) — matches the shipped order
    return out


def build_metros(sites):
    m = collections.OrderedDict()
    for s in sites:
        name = (s.get("metro") or "").strip()
        if not name:
            continue
        r = m.setdefault(name, {"sites": 0, "enr": [], "est": [], "brands": set(), "states": set(), "lat": [], "lng": []})
        r["sites"] += 1
        if is_known(s): r["enr"].append(s["enrolled"])
        if s.get("est_annual_rev") is not None and not est_excluded(s): r["est"].append(s["est_annual_rev"])
        if s.get("brand"): r["brands"].add(s["brand"])
        if s.get("state"): r["states"].add(s["state"])
        if s.get("lat") is not None and s.get("lng") is not None:
            r["lat"].append(s["lat"]); r["lng"].append(s["lng"])
    rows = [{"metro": k, "sites": v["sites"],
             "enrolled": sum(v["enr"]) if v["enr"] else None,
             "est_annual_rev": round(sum(v["est"]), 2) if v["est"] else None,
             "brands": sorted(v["brands"]), "lat": round(sum(v["lat"]) / len(v["lat"]), 4) if v["lat"] else None,
             "lng": round(sum(v["lng"]) / len(v["lng"]), 4) if v["lng"] else None,
             "states": sorted(v["states"])} for k, v in m.items()]
    rows.sort(key=lambda r: (-r["sites"], r["metro"]))
    return rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=str(ROOT0))
    ap.add_argument("--as-of", required=True)
    ap.add_argument("--week", nargs=2, required=True)
    ap.add_argument("--wave", default=None)
    ap.add_argument("--wave-label", default=None)
    ap.add_argument("--history", default=None, help="relative path of the pre-pull history snapshot")
    ap.add_argument("--n-touched", type=int, default=None)
    ap.add_argument("--note", default="")
    ap.add_argument("--verify-map", action="store_true",
                    help="after the rebuild, headless-check the Houston Heights map view")
    ap.add_argument("--spa-root", default=None,
                    help="directory that contains map.html + assets/ for --verify-map "
                         "(defaults to dashboard/ if map.html is there)")
    a = ap.parse_args()
    ROOT = Path(a.root).resolve()
    D = ROOT / "dashboard/data"
    stamp_path = ROOT / "data/wave2/BUILD_STAMP.json"

    sites_in = json.loads((ROOT / "data/sites_unified_v2.json").read_text())
    cov = coverage_block(sites_in)

    # 1. BUILD_STAMP
    st = json.loads(stamp_path.read_text())
    st.update({"generated_at": a.as_of, "as_of": a.as_of,
               "observation_week": {"from": a.week[0], "to": a.week[1]},
               "sites_n": len(sites_in), "coverage_enrolled_known_vs_total": cov})
    if a.wave: st["wave"] = a.wave
    if a.wave_label: st["wave_label"] = a.wave_label
    if a.history: st["history_pre_pull"] = a.history
    if a.note: st["note"] = a.note
    st["enrollment_log"] = "data/wave2/enrollment_log.csv"
    stamp_path.write_text(json.dumps(st, indent=2) + "\n")

    # 2-3. builders
    # Unleashed Est.$ is nulled right after the sites build (build_dashboard_data.py re-derives it
    # from enrolled x price), before build_markets.py's loud source-file guard runs.
    for cmd in (["scripts/build_dashboard_data.py"], ["scripts/null_unleashed_est.py", "--root", str(ROOT)],
                ["scripts/build_markets.py", "--root", str(ROOT)]):
        r = subprocess.run([sys.executable] + cmd, cwd=ROOT, capture_output=True, text=True)
        if r.returncode:
            sys.exit(f"{cmd[0]} failed:\n{r.stderr[-2000:]}")

    # 4. post-process (read site rows from sites.js; sites_rows accepts wrap or flat list)
    sj = jsg(D / "sites.js")
    sites = sites_rows(sj)
    assert len(sites) == len(sites_in) == cov["n_total"]
    brands = build_brands(sites)
    enr_ref = {"as_of": a.as_of, "obs_week": {"from": a.week[0], "to": a.week[1]},
               "history_pre_pull": a.history, "platforms_refreshed": REFRESHED,
               "n_sites_touched": a.n_touched,
               "enrolled_sum": sum(s["enrolled"] for s in sites if is_known(s)),
               "enrolled_sum_fresh": sum(s["enrolled"] for s in sites if is_known(s) and s.get("enrollment_as_of") == a.as_of) if False else None,
               "coverage": f"{cov['n_known']}/{cov['n_total']} = {cov['pct_known']}%",
               "log": "data/enrollment_log.json"}
    # fresh sum from the unified file (enrollment_as_of stamp isn't carried into site rows)
    enr_ref["enrolled_sum_fresh"] = sum(s["enrolled"] for s in sites_in
                                        if is_known(s) and s.get("enrollment_as_of") == a.as_of)
    enr_ref["n_known_fresh"] = sum(1 for s in sites_in if is_known(s) and s.get("enrollment_as_of") == a.as_of)

    m = sj["meta"]
    m["brands"] = brands
    m["n_brands"] = len(brands)
    m["observation_week"] = {"from": a.week[0], "to": a.week[1]}
    m["coverage_enrolled_known_vs_total"] = cov
    m["enrollment_refresh"] = enr_ref
    write_js(D / "sites.js", "MARKETINTEL", sj)
    # Keep sites.json in the same wrapped {meta, snapshots} shape as sites.js.
    # The b1f8889 map loader accepts a flat array too, but Monday writes this live shape.
    (D / "sites.json").write_text(json.dumps(sj, separators=(",", ":")))
    (D / "brands.json").write_text(json.dumps(brands, separators=(",", ":")))

    mk = jsg(D / "markets.js")
    mk["meta"]["coverage_enrolled_known_vs_total"] = cov
    mk["meta"]["observation_week"] = {"from": a.week[0], "to": a.week[1]}
    write_js(D / "markets.js", "MARKETINTEL_MARKETS", mk)
    (D / "markets.json").write_text(json.dumps(mk, separators=(",", ":")))
    (D / "trade-areas.json").write_text(json.dumps(mk["trade_areas"], separators=(",", ":")))
    (D / "metros.json").write_text(json.dumps(build_metros(sites), separators=(",", ":")))

    old_meta = json.loads((D / "meta.json").read_text()) if (D / "meta.json").exists() else {}
    meta = {}
    for k in ["as_of", "week", "source", "generated", "revenue_methodology", "legend_notes", "presets", "geo_stats", "data_quality"]:
        meta[k] = m[k]
    meta["n_sites_raw"] = len(sites)
    meta["n_sites_visible"] = sum(1 for s in sites if not s.get("likely_closed") and not s.get("is_junk"))
    meta["n_brands"] = len(brands)
    mm = mk["meta"]
    meta["n_markets"] = mm.get("n_markets", len(mk["markets"]))
    meta["n_trade_areas"] = mm.get("n_trade_areas", len(mk["trade_areas"]))
    for k in ["unassigned_sites", "plausibility", "enrollment_model_by_category", "national_median_hh_income",
              "national_median_price_by_category", "caveat", "demand_source", "geography"]:
        if k in mm:
            meta[k] = mm[k]
    meta["observation_week"] = {"from": a.week[0], "to": a.week[1]}
    meta["coverage_enrolled_known_vs_total"] = cov
    meta["enrollment_refresh"] = {k: enr_ref[k] for k in ("as_of", "obs_week", "history_pre_pull", "n_sites_touched", "coverage")}
    meta["enrollment_refresh"]["log"] = "data/enrollment_log.json"
    (D / "meta.json").write_text(json.dumps(meta, indent=2))

    shutil.copyfile(D / "sites.js", ROOT / "data/wave2/sites.js")
    shutil.copyfile(D / "brands.json", ROOT / "data/wave2/brands.json")

    # 5. stamp counts
    rep = json.loads((ROOT / "build_report.json").read_text())
    st = json.loads(stamp_path.read_text())
    st["brands"] = len(brands)
    st["markets"] = meta["n_markets"]; st["trade_areas"] = meta["n_trade_areas"]
    st["platforms"] = dict(collections.Counter(s["platform"] for s in sites))
    # holds must track the current plausibility flagged-site count (not a stale prior value)
    flagged = None
    if isinstance(rep.get("plausibility"), dict) and "flagged_sites" in rep["plausibility"]:
        flagged = rep["plausibility"]["flagged_sites"]
    elif isinstance(mm.get("plausibility"), dict) and "flagged_sites" in mm["plausibility"]:
        flagged = mm["plausibility"]["flagged_sites"]
    if flagged is not None:
        st["holds"] = flagged
        st["plausibility_holds"] = flagged
    stamp_path.write_text(json.dumps(st, indent=2) + "\n")

    # sites.json stays the wrapped Hub shape that's live today.
    spa_doc = json.loads((D / "sites.json").read_text())
    if isinstance(spa_doc, list):
        sys.exit("sites.json must stay the wrapped {meta, snapshots} shape (not a flat array)")
    spa_sites = sites_rows(spa_doc)
    if len(spa_sites) != len(sites):
        sys.exit(f"sites.json has {len(spa_sites)} rows, Hub sites.js has {len(sites)}")
    _ = [s for s in spa_sites if not s.get("likely_closed") and not s.get("is_junk")]

    if a.verify_map:
        from verify_map_spa import verify_map  # same directory
        spa_root = Path(a.spa_root) if a.spa_root else (ROOT / "dashboard")
        verify_map(spa_root, D, must_pass=True)

    errs = check_est_source_files(ROOT)
    if errs:
        sys.exit("Unleashed Est.$ guard FAILED (%d problems):\n  %s" % (len(errs), "\n  ".join(errs[:20])))

    print(json.dumps({"as_of": a.as_of, "n_sites": len(sites), "n_brands": len(brands), "coverage": cov["n_known"], "of": cov["n_total"],
                      "pct": cov["pct_known"], "markets": meta["n_markets"], "trade_areas": meta["n_trade_areas"],
                      "holds": st["holds"], "enrichment": enr_ref["enrolled_sum"]}))


if __name__ == "__main__":
    main()
