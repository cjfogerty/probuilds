#!/usr/bin/env python3
"""Build data/wave2/freshness.json — per-platform and per-brand enrollment freshness.

    python3 scripts/build_freshness.py
    python3 scripts/build_freshness.py --as-of 2026-12-07
    python3 scripts/build_freshness.py --sites dashboard/data/sites.json \
        --pull-dir data/wave2/pulls/2026-12-07 --as-of 2026-12-07

A real fresh read is a site with a known (non-null, non-placeholder) enrollment
or reservation value whose observation_week_start is the current pull week
(Monday of --as-of through the following Sunday). Placeholder or zero/null
rows and carried-forward prior stamps do not count.

A refreshable platform with 0 real fresh reads is missed_this_pull.
A refreshable platform with some real fresh reads and some sites still stamped
on a prior week is partial_held.

Null-by-design platforms (sportsengine, web_discovery, leadconnector, mygym)
are marked not_refreshable and are not listed as stale / missed alerts.
"""
from __future__ import annotations

import argparse
import json
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
NOT_REFRESHABLE = ["sportsengine", "web_discovery", "leadconnector", "mygym"]
STALE_AFTER_DAYS = 7
RED_AFTER_DAYS = 13


def parse_day(s):
    if not s:
        return None
    try:
        return date.fromisoformat(str(s)[:10])
    except ValueError:
        return None


def monday_of(d: date) -> date:
    return d - timedelta(days=d.weekday())


def week_end_of(start: date) -> date:
    return start + timedelta(days=6)


def known(e, cap):
    """enrolled non-null AND not a 0-enrolled / missing-or-zero-capacity placeholder."""
    return e is not None and not (e == 0 and not cap)


def is_placeholder(e, cap):
    return e == 0 and not cap


def load_sites(path: Path):
    obj = json.loads(path.read_text())
    if isinstance(obj, list):
        return obj, {}
    if isinstance(obj, dict) and "snapshots" in obj:
        snap = obj["snapshots"][-1]
        meta = dict(obj.get("meta") or {})
        if snap.get("week_start") and "week" not in meta:
            meta["week"] = {"from": snap.get("week_start"), "to": snap.get("week_end")}
        if snap.get("as_of") and "as_of" not in meta:
            meta["as_of"] = snap.get("as_of")
        return snap["sites"], meta
    if isinstance(obj, dict) and "sites" in obj:
        return obj["sites"], obj.get("meta") or {}
    raise SystemExit(f"unrecognized sites file: {path}")


def default_sites_path() -> Path:
    for cand in (
        ROOT / "dashboard/data/sites.json",
        ROOT / "data/wave2/sites_unified_v2.json",
    ):
        if cand.is_file():
            return cand
    return ROOT / "data/wave2/sites_unified_v2.json"


def rel(p):
    """Repo-relative path string (keeps absolute box paths out of committed JSON)."""
    try:
        return str(Path(p).resolve().relative_to(ROOT))
    except ValueError:
        return str(p)


def default_out_path() -> Path:
    return ROOT / "data/wave2/freshness.json"


def site_week_start(s):
    return parse_day(s.get("observation_week_start") or s.get("week_start"))


def site_week_end(s, start=None):
    end = parse_day(s.get("observation_week_end") or s.get("week_end"))
    if end:
        return end
    if start:
        return week_end_of(start)
    return None


def week_key(start, end):
    if not start:
        return None
    return f"{start.isoformat()}..{(end or start).isoformat()}"


def load_pull_statuses(pull_dir: Path | None):
    """Map site_id -> {platform, status, detail} from enroll_*.json plus TeamUnify errors."""
    by_id = {}
    alias_errors = defaultdict(list)  # platform -> {alias_lower: detail}
    if not pull_dir or not pull_dir.is_dir():
        return by_id, {}
    for path in sorted(pull_dir.glob("enroll_*.json")):
        try:
            obj = json.loads(path.read_text())
        except (OSError, json.JSONDecodeError):
            continue
        plat = obj.get("platform") or path.stem.replace("enroll_", "")
        sites = obj.get("sites") or {}
        if isinstance(sites, dict):
            for sid, rec in sites.items():
                if not isinstance(rec, dict):
                    rec = {}
                by_id[sid] = {
                    "platform": plat,
                    "status": rec.get("status") or rec.get("pull_status") or "ok",
                    "detail": rec.get("evidence") or rec.get("err") or rec.get("error"),
                }
        for err in obj.get("errors") or []:
            if not isinstance(err, dict):
                continue
            alias = str(err.get("alias") or "").strip()
            if not alias:
                continue
            alias_errors[plat].append(
                (alias.lower(), err.get("err") or err.get("error") or "collector_error")
            )
    return by_id, alias_errors


def reason_for(site, pull_by_id, alias_errors, pull_start):
    """Human/stable reason a site is held or is a this-week placeholder."""
    sid = site.get("id")
    plat = site.get("platform")
    rec = pull_by_id.get(sid) if sid else None
    start = site_week_start(site)
    if rec:
        status = rec.get("status") or "unknown"
        if start == pull_start:
            if known(site.get("enrolled"), site.get("capacity")):
                return "ok"
            if is_placeholder(site.get("enrolled"), site.get("capacity")):
                return "placeholder_this_week"
            return status
        # prior stamp
        return status or "held_prior"
    # not in the pull file
    alias = None
    if sid and ":" in str(sid):
        parts = str(sid).split(":")
        if len(parts) >= 2:
            alias = parts[1].lower()
    for a, detail in alias_errors.get(plat, []):
        if alias and a == alias:
            if detail and "HTTP 500" in str(detail):
                return "pull_failed"
            return "pull_failed"
    if start != pull_start:
        return "not_in_pull"
    return "not_in_pull"


def bucket():
    return {
        "n_total": 0,
        "n_known": 0,
        "n_fresh_real": 0,
        "n_held_prior": 0,
        "n_held_known": 0,
        "n_held_placeholder": 0,
        "n_held_null": 0,
        "n_placeholder": 0,
        "n_placeholder_this_week": 0,
        "n_null": 0,
        "n_null_this_week": 0,
        "stamps": defaultdict(int),
        "newest_any": None,
        "oldest_any": None,
        "newest_known": None,
        "oldest_known": None,
        "reasons_held": Counter(),
        "reasons_held_known": Counter(),
        "reason_details_held": Counter(),
    }


def touch_week(slot_parent, key, start, end, is_known):
    rec = {"week_start": start.isoformat(), "week_end": (end or start).isoformat()}
    cur = slot_parent[key]
    if cur is None or start > date.fromisoformat(cur["week_start"]):
        if "newest" in key or key.startswith("newest"):
            slot_parent[key] = rec
    if "oldest" in key:
        if cur is None or start < date.fromisoformat(cur["week_start"]):
            slot_parent[key] = rec


def add(b, s, pull_start, pull_by_id, alias_errors):
    b["n_total"] += 1
    e, cap = s.get("enrolled"), s.get("capacity")
    is_known = known(e, cap)
    is_ph = is_placeholder(e, cap)
    is_null = e is None
    if is_known:
        b["n_known"] += 1
    if is_ph:
        b["n_placeholder"] += 1
    if is_null:
        b["n_null"] += 1
    start = site_week_start(s)
    end = site_week_end(s, start)
    if start:
        key = week_key(start, end)
        b["stamps"][key] += 1
        for slot in ("newest_any", "oldest_any"):
            cur = b[slot]
            if slot.startswith("newest"):
                if cur is None or start > date.fromisoformat(cur["week_start"]):
                    b[slot] = {"week_start": start.isoformat(), "week_end": (end or start).isoformat()}
            else:
                if cur is None or start < date.fromisoformat(cur["week_start"]):
                    b[slot] = {"week_start": start.isoformat(), "week_end": (end or start).isoformat()}
        if is_known:
            for slot in ("newest_known", "oldest_known"):
                cur = b[slot]
                if slot.startswith("newest"):
                    if cur is None or start > date.fromisoformat(cur["week_start"]):
                        b[slot] = {"week_start": start.isoformat(), "week_end": (end or start).isoformat()}
                else:
                    if cur is None or start < date.fromisoformat(cur["week_start"]):
                        b[slot] = {"week_start": start.isoformat(), "week_end": (end or start).isoformat()}
    this_week = start == pull_start if start else False
    if this_week and is_known:
        b["n_fresh_real"] += 1
    if this_week and is_ph:
        b["n_placeholder_this_week"] += 1
    if this_week and is_null:
        b["n_null_this_week"] += 1
    if not this_week:
        b["n_held_prior"] += 1
        if is_known:
            b["n_held_known"] += 1
        elif is_ph:
            b["n_held_placeholder"] += 1
        else:
            b["n_held_null"] += 1
        reason = reason_for(s, pull_by_id, alias_errors, pull_start)
        b["reasons_held"][reason] += 1
        if is_known:
            b["reasons_held_known"][reason] += 1


def reason_rows(b):
    rows = []
    for reason, n in b["reasons_held"].most_common():
        rows.append({
            "reason": reason,
            "n": n,
            "n_known": int(b["reasons_held_known"].get(reason, 0)),
        })
    return rows


GUARD_REASONS = {"current_term_not_listed", "current_term_guard"}


def held_by_class(b):
    """Collapse held reasons into pull_failed / current_term_guard / other."""
    out = {"pull_failed": 0, "current_term_guard": 0, "other": 0}
    for reason, n in b["reasons_held"].items():
        if reason == "pull_failed":
            out["pull_failed"] += n
        elif reason in GUARD_REASONS:
            out["current_term_guard"] += n
        else:
            out["other"] += n
    out["total"] = sum(out.values())
    return out


def finalize(name, kind, platform, b, as_of, pull_start, pull_end,
             not_refreshable=False, brand_id=None):
    last_real = b["newest_known"]
    last_any = b["newest_any"]
    # Chip / age come from the newest REAL (known) stamp, never a placeholder row.
    last_week = last_real or (None if not_refreshable else last_any)
    if last_real:
        start = date.fromisoformat(last_real["week_start"])
        age = (as_of - start).days
    elif last_any and not last_real:
        # only placeholders / nulls: do not treat a placeholder week as a refresh
        start = date.fromisoformat(last_any["week_start"])
        age = (as_of - start).days if start != pull_start else None
        last_week = last_any if start != pull_start else None
        if start == pull_start:
            age = None
            last_week = None
    else:
        age = None
        last_week = None

    # Missed only when the unit has known values that were not re-read this week.
    # Placeholder-only or null-by-nature brands are not "missed".
    missed = (not not_refreshable) and b["n_fresh_real"] == 0 and b["n_known"] > 0
    partial = (not not_refreshable) and b["n_fresh_real"] > 0 and b["n_held_prior"] > 0
    # "stale" in the classic 7-day sense, but based on the last REAL stamp, and
    # also true when the platform missed this pull (even if the real stamp is
    # still inside a 7-day window — e.g. Nov 30 seen on Dec 7).
    stale = (not not_refreshable) and (missed or age is None or age > STALE_AFTER_DAYS)
    rec = {
        "kind": kind,
        "platform": platform,
        "brand": name if kind == "brand" else None,
        "brand_id": brand_id,
        "current_pull_week": {
            "week_start": pull_start.isoformat(),
            "week_end": pull_end.isoformat(),
        },
        "last_refreshed_observation_week": last_week,
        "last_real_observation_week": last_real,
        "age_days": age,
        "n_sites_refreshed": b["n_fresh_real"],
        "n_sites_fresh_real": b["n_fresh_real"],
        "n_sites_held_prior": b["n_held_prior"],
        "n_sites_held_known": b["n_held_known"],
        "n_sites_held_placeholder": b["n_held_placeholder"],
        "n_sites_held_null": b["n_held_null"],
        "n_sites_placeholder": b["n_placeholder"],
        "n_sites_placeholder_this_week": b["n_placeholder_this_week"],
        "n_sites_null": b["n_null"],
        "n_sites_total": b["n_total"],
        "n_sites_known": b["n_known"],
        "pct_refreshed": round(100 * b["n_fresh_real"] / b["n_total"], 1) if b["n_total"] else None,
        "missed_this_pull": missed,
        "partial_held": partial,
        # --- additive v2.1 fields (display + audit) ---
        "n_fresh_this_pull": b["n_fresh_real"],
        "n_held": held_by_class(b),
        "n_placeholder": b["n_placeholder"],
        "n_placeholder_this_week": b["n_placeholder_this_week"],
        "n_null_this_week": b["n_null_this_week"],
        "n_total": b["n_total"],
        "last_real_read_date": last_real["week_start"] if last_real else None,
        "stale": stale,
        "not_refreshable": not_refreshable,
        "held_reasons": reason_rows(b),
        "observation_week_stamps": dict(sorted(b["stamps"].items())),
    }
    return rec


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--as-of", default=None, help="YYYY-MM-DD (default: today America/Chicago, or sites meta.as_of)")
    ap.add_argument("--sites", default=None)
    ap.add_argument("--out", default=None)
    ap.add_argument("--pull-dir", default=None, help="Directory of enroll_*.json for held-reason splits")
    a = ap.parse_args()

    sites_path = Path(a.sites) if a.sites else default_sites_path()
    sites, meta = load_sites(sites_path)

    if a.as_of:
        as_of = date.fromisoformat(a.as_of)
    elif meta.get("as_of"):
        as_of = date.fromisoformat(str(meta["as_of"])[:10])
    else:
        as_of = datetime.now().date()

    week_meta = meta.get("week") or meta.get("observation_week") or {}
    if isinstance(week_meta, dict) and week_meta.get("from"):
        pull_start = date.fromisoformat(str(week_meta["from"])[:10])
        pull_end = date.fromisoformat(str(week_meta.get("to") or week_end_of(pull_start))[:10])
    else:
        pull_start = monday_of(as_of)
        pull_end = week_end_of(pull_start)

    pull_dir = Path(a.pull_dir) if a.pull_dir else (ROOT / "data/wave2/pulls" / as_of.isoformat())
    if not pull_dir.is_dir():
        pull_dir = None
    pull_by_id, alias_errors = load_pull_statuses(pull_dir)

    plat, brand = defaultdict(bucket), defaultdict(bucket)
    brand_meta = {}
    for s in sites:
        p = s.get("platform") or "unknown"
        add(plat[p], s, pull_start, pull_by_id, alias_errors)
        bname = s.get("brand_name") or s.get("brand") or (
            f"{p}:{s.get('brand_id')}" if s.get("brand_id") is not None else None)
        if p not in NOT_REFRESHABLE and bname:
            key = (p, str(s.get("brand_id")) if s.get("brand_id") is not None else bname)
            add(brand[key], s, pull_start, pull_by_id, alias_errors)
            brand_meta[key] = {"name": bname, "brand_id": s.get("brand_id"), "platform": p}

    platforms = []
    for p, b in sorted(plat.items(), key=lambda x: -x[1]["n_total"]):
        platforms.append(finalize(p, "platform", p, b, as_of, pull_start, pull_end,
                                  not_refreshable=p in NOT_REFRESHABLE))
    brands = []
    for key, b in sorted(brand.items(), key=lambda x: -x[1]["n_total"]):
        meta_b = brand_meta[key]
        brands.append(finalize(meta_b["name"], "brand", meta_b["platform"], b, as_of,
                               pull_start, pull_end,
                               not_refreshable=meta_b["platform"] in NOT_REFRESHABLE,
                               brand_id=meta_b["brand_id"]))

    stale_platforms = [p["platform"] for p in platforms if p["stale"]]
    missed_platforms = [p["platform"] for p in platforms if p["missed_this_pull"]]
    partial_platforms = [p["platform"] for p in platforms if p["partial_held"]]
    missed_set = set(missed_platforms)
    stale_brands = []
    for b in brands:
        # Leftover-stamp drill: known values not re-read this week, on a platform
        # that itself is not a full miss (those are covered by the platform banner).
        if b["not_refreshable"] or b["platform"] in missed_set:
            continue
        if b["n_sites_held_known"] > 0 or (
            b["age_days"] is not None and b["age_days"] > STALE_AFTER_DAYS and b["n_sites_known"] > 0
        ):
            stale_brands.append({
                "platform": b["platform"],
                "brand": b["brand"],
                "brand_id": b["brand_id"],
                "age_days": b["age_days"],
                "last_refreshed_observation_week": b["last_refreshed_observation_week"],
                "n_sites_refreshed": b["n_sites_refreshed"],
                "n_sites_fresh_real": b["n_sites_fresh_real"],
                "n_sites_held_known": b["n_sites_held_known"],
                "n_sites_total": b["n_sites_total"],
                "missed_this_pull": b["missed_this_pull"],
                "partial_held": b["partial_held"],
                "stale": b["stale"],
            })

    payload = {
        "schema": "marketintel.freshness.v2",
        "as_of": as_of.isoformat(),
        "tz": "America/Chicago",
        "stale_after_days": STALE_AFTER_DAYS,
        "red_after_days": RED_AFTER_DAYS,
        "current_pull_week": {
            "week_start": pull_start.isoformat(),
            "week_end": pull_end.isoformat(),
        },
        "sites_source": rel(sites_path),
        "pull_dir": rel(pull_dir) if pull_dir else None,
        "definition": {
            "current_pull_week": "Monday of as_of (or sites.json meta.week) through the following Sunday",
            "real_fresh_read": "known enrollment/reservation (non-null, not a 0-enrolled/0-or-null-capacity placeholder) AND observation_week_start equals the current pull week",
            "age_days": "as_of minus the newest observation_week_start among KNOWN (non-placeholder) sites; placeholder rows do not set the stamp",
            "stale": "missed_this_pull, or last real observation_week_start is missing or older than 7 days",
            "missed_this_pull": "refreshable platform/brand with 0 real fresh reads in the current pull week",
            "partial_held": "some real fresh reads this pull week AND at least one site still stamped on a prior week",
            "n_sites_refreshed": "same as n_sites_fresh_real: sites with a real non-null read in the current pull week only (not a 7-day window)",
            "n_sites_held_prior": "sites whose observation_week_start is missing or not the current pull week",
            "known": "enrolled non-null AND not a 0-enrolled/0-capacity placeholder",
            "not_refreshable": ("platforms with no public seat counts; enrollment stays null by design "
                                f"({', '.join(NOT_REFRESHABLE)})"),
        },
        "not_refreshable_platforms": NOT_REFRESHABLE,
        "stale_alert": {
            "n_stale_platforms": len(stale_platforms),
            "n_missed_this_pull": len(missed_platforms),
            "n_partial_held": len(partial_platforms),
            "n_stale_brands": len(stale_brands),
            "platforms": stale_platforms,
            "missed_this_pull": missed_platforms,
            "partial_held": partial_platforms,
            "brands": stale_brands,
        },
        "platforms": platforms,
        "brands": brands,
        "n_sites": len(sites),
    }
    out = Path(a.out) if a.out else default_out_path()
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(payload, indent=2) + "\n")
    if not a.out:
        # keep the SPA copy in lock-step with data/wave2/freshness.json
        mirror = ROOT / "dashboard/data/freshness.json"
        mirror.parent.mkdir(parents=True, exist_ok=True)
        mirror.write_text(out.read_text())
    print(json.dumps({
        "as_of": payload["as_of"],
        "out": str(out),
        "sites_source": str(sites_path),
        "pull_dir": str(pull_dir) if pull_dir else None,
        "current_pull_week": payload["current_pull_week"],
        "missed_this_pull": missed_platforms,
        "partial_held": partial_platforms,
        "stale_platforms": stale_platforms,
        "n_stale_brands": len(stale_brands),
        "platforms": [{
            "platform": p["platform"],
            "n_fresh_real": p["n_sites_fresh_real"],
            "n_held_prior": p["n_sites_held_prior"],
            "n_held_known": p["n_sites_held_known"],
            "n_placeholder": p["n_sites_placeholder"],
            "n_placeholder_this_week": p["n_sites_placeholder_this_week"],
            "n_total": p["n_sites_total"],
            "missed_this_pull": p["missed_this_pull"],
            "partial_held": p["partial_held"],
            "last_real": p["last_real_observation_week"],
            "held_reasons": p["held_reasons"],
        } for p in platforms],
    }, indent=2))


if __name__ == "__main__":
    main()
