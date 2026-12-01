#!/usr/bin/env python3
"""Build compact enrollment_trends.json from current sites + read-only history slims.

Does not fold new pulls, overwrite history, or invent enrollment/Est.$.
A point is unique by observation_week_end (carried-forward stamps are not
replayed as new weeks). Unleashed values are tagged as reservations.
"""
from __future__ import annotations

import json
import os
from collections import defaultdict
from pathlib import Path

RESERVATION_PLATFORMS = {"unleashed"}

# Workspace history (full slims) plus current dashboard sites.
ROOT = Path(__file__).resolve().parents[1]
HIST_ROOTS = [
    ROOT / "data/wave2/history",
    Path("/workspace/marketintel-dashboard/data/wave2/history"),
    Path("/tmp/pb/marketintel/data/wave2/history"),
]
CURRENT_SITES = ROOT / "dashboard/data/sites.json"
OUT_DEFAULT = ROOT / "dashboard/data/enrollment_trends.json"

# Pre-pull snapshots of a refresh that has not been folded must be skipped
# (they duplicate current state). The 2026-11-30 unleashed pre-pull is one.
SKIP_REASONS = {"unleashed_refresh_pre_pull"}


def is_known(enrolled, capacity) -> bool:
    if enrolled is None:
        return False
    try:
        e = float(enrolled)
    except (TypeError, ValueError):
        return False
    if e == 0 and not capacity:
        return False
    return True


def week_end(s: dict):
    return s.get("observation_week_end") or s.get("obs_week_end") or s.get("week_end")


def week_start(s: dict):
    return s.get("observation_week_start") or s.get("obs_week_start") or s.get("week_start")


def load_current():
    doc = json.loads(CURRENT_SITES.read_text())
    snaps = doc.get("snapshots") or []
    sites = snaps[-1]["sites"] if snaps else (doc if isinstance(doc, list) else [])
    metro_of = {}
    brand_name = {}
    brand_plat = {}
    rows = []
    for s in sites:
        sid = str(s.get("id") or s.get("park_id") or "")
        if not sid:
            continue
        metro_of[sid] = (s.get("metro") or "").strip() or None
        if s.get("brand_id") is not None:
            brand_name[str(s["brand_id"])] = s.get("brand")
            brand_plat[str(s["brand_id"])] = s.get("platform")
        rows.append(s)
    return rows, metro_of, brand_name, brand_plat, (doc.get("meta") or {}).get("as_of")


def iter_history_slims(metro_of):
    seen = set()
    roots = []
    for r in HIST_ROOTS:
        if r.is_dir():
            roots.append(r)
    for root in roots:
        for d in sorted(root.iterdir()):
            if not d.is_dir():
                continue
            if d.name in seen:
                continue
            meta_p = d / "snapshot_meta.json"
            reason = ""
            if meta_p.exists():
                try:
                    reason = json.loads(meta_p.read_text()).get("reason") or ""
                except Exception:
                    reason = ""
            if reason in SKIP_REASONS or "unleashed_refresh" in d.name:
                continue
            slim = d / "sites_enrollment_slim.json"
            if not slim.exists():
                continue
            seen.add(d.name)
            yield d.name, json.loads(slim.read_text())


def add_point(store, key, we, ws, enrolled, meta=None):
    if key is None or we is None or enrolled is None:
        return
    rec = store[key]
    pts = rec["points"]
    if we in pts:
        # later snapshots win for the same week (should be identical)
        pts[we]["enrolled"] = enrolled if not isinstance(enrolled, dict) else pts[we]["enrolled"]
        if isinstance(enrolled, (int, float)):
            # For aggregates we pass incremental sums in a second path.
            pass
        return
    pts[we] = {"week_end": we, "week_start": ws, "enrolled": enrolled, "n": 1}
    if meta:
        rec.update(meta)


def main():
    current, metro_of, brand_name, brand_plat, as_of = load_current()

    # site_id -> week_end -> {enrolled, week_start, platform, brand_id, brand, metro}
    site_weeks: dict[str, dict] = defaultdict(dict)

    def ingest(sites, id_field_candidates):
        for s in sites:
            sid = None
            for f in id_field_candidates:
                if s.get(f):
                    sid = str(s[f])
                    break
            if not sid:
                continue
            if not is_known(s.get("enrolled"), s.get("capacity")):
                continue
            we = week_end(s)
            if not we:
                continue
            plat = (s.get("platform") or "").lower()
            bid = s.get("brand_id")
            bname = s.get("brand") or s.get("brand_name") or brand_name.get(str(bid) if bid is not None else "")
            site_weeks[sid][we] = {
                "enrolled": float(s["enrolled"]),
                "week_start": week_start(s),
                "platform": plat,
                "brand_id": str(bid) if bid is not None else None,
                "brand": bname,
                "metro": (s.get("metro") or "").strip() or metro_of.get(sid),
            }

    for name, slim in iter_history_slims(metro_of):
        ingest(slim.get("sites") or [], ("park_id", "id"))
    ingest(current, ("id", "park_id"))

    def pack_points(d):
        return [d[k] for k in sorted(d)]

    sites_out = {}
    brands_acc = defaultdict(lambda: defaultdict(lambda: {"enrolled": 0.0, "n": 0, "week_start": None, "platform": None, "brand": None, "metric": "enrolled"}))
    metros_enr = defaultdict(lambda: defaultdict(lambda: {"enrolled": 0.0, "n": 0, "week_start": None}))
    metros_res = defaultdict(lambda: defaultdict(lambda: {"enrolled": 0.0, "n": 0, "week_start": None}))
    plats_acc = defaultdict(lambda: defaultdict(lambda: {"enrolled": 0.0, "n": 0, "week_start": None, "metric": "enrolled"}))

    for sid, weeks in site_weeks.items():
        pts = []
        for we in sorted(weeks):
            w = weeks[we]
            pts.append({
                "week_end": we,
                "week_start": w["week_start"],
                "enrolled": int(w["enrolled"]) if w["enrolled"].is_integer() else w["enrolled"],
            })
            is_res = w["platform"] in RESERVATION_PLATFORMS
            metric = "reservations" if is_res else "enrolled"
            if w["brand_id"] or w["brand"]:
                key = w["brand_id"] or w["brand"]
                cell = brands_acc[key][we]
                cell["enrolled"] += w["enrolled"]
                cell["n"] += 1
                cell["week_start"] = cell["week_start"] or w["week_start"]
                cell["platform"] = w["platform"]
                cell["brand"] = w["brand"]
                cell["metric"] = metric
            if w["metro"]:
                bucket = metros_res if is_res else metros_enr
                cell = bucket[w["metro"]][we]
                cell["enrolled"] += w["enrolled"]
                cell["n"] += 1
                cell["week_start"] = cell["week_start"] or w["week_start"]
            if w["platform"]:
                cell = plats_acc[w["platform"]][we]
                cell["enrolled"] += w["enrolled"]
                cell["n"] += 1
                cell["week_start"] = cell["week_start"] or w["week_start"]
                cell["metric"] = metric
        if pts:
            anyw = weeks[sorted(weeks)[-1]]
            sites_out[sid] = {
                "platform": anyw["platform"],
                "brand": anyw["brand"],
                "metric": "reservations" if anyw["platform"] in RESERVATION_PLATFORMS else "enrolled",
                "points": pts,
            }

    def finalize_agg(acc, with_meta=False):
        out = {}
        for key, weeks in acc.items():
            points = []
            meta = {}
            for we in sorted(weeks):
                cell = weeks[we]
                val = cell["enrolled"]
                points.append({
                    "week_end": we,
                    "week_start": cell.get("week_start"),
                    "enrolled": int(val) if float(val).is_integer() else val,
                    "n": cell["n"],
                })
                if with_meta:
                    meta = {k: cell[k] for k in ("platform", "brand", "metric") if k in cell and cell[k]}
            rec = {"points": points}
            rec.update(meta)
            out[str(key)] = rec
        return out

    out = {
        "schema": "marketintel.enrollment_trends.v1",
        "as_of": as_of,
        "tz": "America/Chicago",
        "note": (
            "Derived from current dashboard sites plus read-only history slims. "
            "Points are unique observation weeks (carried-forward stamps are not new points). "
            "Unleashed is weekly class reservations, not unique kids, and is kept out of enrolled series. "
            "Unknown enrollment is omitted, never 0. Not a fold of any in-flight pull."
        ),
        "history_used": "sites_enrollment_slim.json from enrollment_refresh pre-pull folders; unleashed_refresh_pre_pull skipped",
        "platforms": finalize_agg(plats_acc, with_meta=True),
        "brands": finalize_agg(brands_acc, with_meta=True),
        "metros_enrolled": finalize_agg(metros_enr),
        "metros_reservations": finalize_agg(metros_res),
        "sites": sites_out,
    }
    dest = Path(os.environ.get("TRENDS_OUT") or OUT_DEFAULT)
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(json.dumps(out, separators=(",", ":")) + "\n")
    print("wrote", dest, "bytes", dest.stat().st_size)
    print("platforms", len(out["platforms"]), "brands", len(out["brands"]),
          "metros_enrolled", len(out["metros_enrolled"]),
          "metros_reservations", len(out["metros_reservations"]),
          "sites", len(out["sites"]))
    # summary of point counts
    from collections import Counter
    def pc(bucket):
        return Counter(len(v["points"]) for v in bucket.values())
    print("brand point counts", dict(pc(out["brands"])))
    print("site point counts", dict(pc(out["sites"])))
    print("unleashed brand points", {k: v for k, v in out["brands"].items() if v.get("platform") == "unleashed"})
    print("unleashed platform", out["platforms"].get("unleashed"))


if __name__ == "__main__":
    main()
