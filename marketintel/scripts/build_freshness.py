#!/usr/bin/env python3
"""Build data/wave2/freshness.json — per-platform and per-brand enrollment staleness.

    python3 scripts/build_freshness.py
    python3 scripts/build_freshness.py --as-of 2026-11-30

stale=true when the newest observation_week_start on that platform/brand is older
than 7 days as of --as-of (default: today in America/Chicago).

Null-by-design platforms (sportsengine, web_discovery, leadconnector, and mygym)
are marked not_refreshable and are not listed as stale alerts.
"""
from __future__ import annotations

import argparse, json
from collections import defaultdict
from datetime import date, datetime
from pathlib import Path

ROOT = Path("/workspace/marketintel-dashboard")
SITES = ROOT / "data/wave2/sites_unified_v2.json"
OUT = ROOT / "data/wave2/freshness.json"
NOT_REFRESHABLE = ["sportsengine", "web_discovery", "leadconnector", "mygym"]
# sportsengine, web_discovery, leadconnector are the brief's list; mygym is also
# null-by-design (directory / price-only, no public seat counts).
STALE_AFTER_DAYS = 7


def parse_day(s):
    if not s:
        return None
    try:
        return date.fromisoformat(str(s)[:10])
    except ValueError:
        return None


def known(e, cap):
    return e is not None and not (e == 0 and not cap)


def bucket():
    return {"n_total": 0, "n_refreshed": 0, "n_known": 0,
            "stamps": defaultdict(int), "newest": None, "oldest": None}


def add(b, s, as_of):
    b["n_total"] += 1
    if known(s.get("enrolled"), s.get("capacity")):
        b["n_known"] += 1
    start = parse_day(s.get("observation_week_start") or s.get("week_start"))
    end = parse_day(s.get("observation_week_end") or s.get("week_end"))
    if start:
        key = f"{start.isoformat()}..{(end or start).isoformat()}"
        b["stamps"][key] += 1
        if b["newest"] is None or start > date.fromisoformat(b["newest"]["week_start"]):
            b["newest"] = {"week_start": start.isoformat(),
                           "week_end": (end or start).isoformat()}
        if b["oldest"] is None or start < date.fromisoformat(b["oldest"]["week_start"]):
            b["oldest"] = {"week_start": start.isoformat(),
                           "week_end": (end or start).isoformat()}
        # "refreshed" = this site's stamp is the platform/brand's current week,
        # computed later; for now count sites whose week_start is within 7 days.
        age = (as_of - start).days
        if age <= STALE_AFTER_DAYS:
            b["n_refreshed"] += 1


def finalize(name, kind, platform, b, as_of, not_refreshable=False, brand_id=None):
    newest = b["newest"]
    if newest:
        start = date.fromisoformat(newest["week_start"])
        age = (as_of - start).days
        last_week = newest
    else:
        age = None
        last_week = None
    stale = (not not_refreshable) and (age is None or age > STALE_AFTER_DAYS)
    rec = {
        "kind": kind,
        "platform": platform,
        "brand": name if kind == "brand" else None,
        "brand_id": brand_id,
        "last_refreshed_observation_week": last_week,
        "age_days": age,
        "n_sites_refreshed": b["n_refreshed"],
        "n_sites_total": b["n_total"],
        "n_sites_known": b["n_known"],
        "pct_refreshed": round(100 * b["n_refreshed"] / b["n_total"], 1) if b["n_total"] else None,
        "stale": stale,
        "not_refreshable": not_refreshable,
        "observation_week_stamps": dict(sorted(b["stamps"].items())),
    }
    return rec


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--as-of", default=None, help="YYYY-MM-DD (default: today America/Chicago)")
    ap.add_argument("--sites", default=str(SITES))
    ap.add_argument("--out", default=str(OUT))
    a = ap.parse_args()
    as_of = date.fromisoformat(a.as_of) if a.as_of else datetime.now().date()

    sites = json.loads(Path(a.sites).read_text())
    plat, brand = defaultdict(bucket), defaultdict(bucket)
    brand_meta = {}
    for s in sites:
        p = s.get("platform") or "unknown"
        add(plat[p], s, as_of)
        bname = s.get("brand_name") or s.get("brand") or (
            f"{p}:{s.get('brand_id')}" if s.get("brand_id") is not None else None)
        # For huge directory platforms, skip per-brand rows except when the brand
        # has a real name and the platform is refreshable. We still always emit
        # per-brand for refreshable platforms. For not_refreshable, emit a single
        # platform row only (brands would be thousands of SportsEngine orgs).
        if p not in NOT_REFRESHABLE and bname:
            key = (p, str(s.get("brand_id")) if s.get("brand_id") is not None else bname)
            add(brand[key], s, as_of)
            brand_meta[key] = {"name": bname, "brand_id": s.get("brand_id"), "platform": p}

    platforms = []
    for p, b in sorted(plat.items(), key=lambda x: -x[1]["n_total"]):
        platforms.append(finalize(p, "platform", p, b, as_of,
                                  not_refreshable=p in NOT_REFRESHABLE))
    brands = []
    for key, b in sorted(brand.items(), key=lambda x: -x[1]["n_total"]):
        meta = brand_meta[key]
        brands.append(finalize(meta["name"], "brand", meta["platform"], b, as_of,
                               not_refreshable=meta["platform"] in NOT_REFRESHABLE,
                               brand_id=meta["brand_id"]))

    stale_platforms = [p["platform"] for p in platforms if p["stale"]]
    stale_brands = [{"platform": b["platform"], "brand": b["brand"], "brand_id": b["brand_id"],
                     "age_days": b["age_days"],
                     "last_refreshed_observation_week": b["last_refreshed_observation_week"],
                     "n_sites_refreshed": b["n_sites_refreshed"], "n_sites_total": b["n_sites_total"]}
                    for b in brands if b["stale"]]

    payload = {
        "schema": "marketintel.freshness.v1",
        "as_of": as_of.isoformat(),
        "tz": "America/Chicago",
        "stale_after_days": STALE_AFTER_DAYS,
        "definition": {
            "age_days": "as_of minus the newest observation_week_start on that platform/brand",
            "stale": f"newest observation_week_start is older than {STALE_AFTER_DAYS} days (or missing)",
            "n_sites_refreshed": f"sites whose observation_week_start is within {STALE_AFTER_DAYS} days of as_of",
            "known": "enrolled non-null AND not a 0-enrolled/0-capacity placeholder",
            "not_refreshable": ("platforms with no public seat counts; enrollment stays null by design "
                                f"({', '.join(NOT_REFRESHABLE)})"),
        },
        "not_refreshable_platforms": NOT_REFRESHABLE,
        "stale_alert": {
            "n_stale_platforms": len(stale_platforms),
            "n_stale_brands": len(stale_brands),
            "platforms": stale_platforms,
            "brands": stale_brands,
        },
        "platforms": platforms,
        "brands": brands,
        "n_sites": len(sites),
    }
    Path(a.out).write_text(json.dumps(payload, indent=2) + "\n")
    print(json.dumps({
        "as_of": payload["as_of"], "out": a.out,
        "stale_platforms": stale_platforms,
        "n_stale_brands": len(stale_brands),
        "stale_brands": stale_brands[:20],
    }, indent=2))


if __name__ == "__main__":
    main()
