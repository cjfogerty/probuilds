#!/usr/bin/env python3
"""Append-only running enrollment log.

  python3 scripts/enrollment_log_append.py data/wave2/pulls/YYYY-MM-DD/enrollment_log_rows.csv

Reads Intel Snatcher's per-pull `enrollment_log_rows.csv` (date, platform, n_known, n_total,
pct_known, n_known_fresh, enrolled_total_known, enrolled_total_fresh, stamp_note — one block
per date, ALL row included) and appends every (date, platform) that is NOT already in
data/wave2/enrollment_log.csv. Rows already present are never changed: if the incoming row
differs from the stored one the script stops and tells you (history is not rewritten).
Writes data/wave2/enrollment_log.csv + .json, and dashboard/data/enrollment_log.json.
Corrections to rows already logged go in data/wave2/enrollment_log_corrections.csv
(append-only; one row per (date, platform, field) override). The log itself is never edited.

Unknown enrollment is never 0: sites_known counts only sites with real enrollment
(enrolled non-null and not a 0-enrolled/0-capacity placeholder); everything else stays in
the denominator (sites_total). enrolled_total counts known sites only.
"""
import csv, json, sys, shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LOG_CSV = ROOT / "data/wave2/enrollment_log.csv"
LOG_JSON = ROOT / "data/wave2/enrollment_log.json"
DASH_JSON = ROOT / "dashboard/data/enrollment_log.json"

COLUMNS = ["date", "platform", "sites_known", "sites_total", "coverage_pct", "enrolled_total",
           "enrolled_total_fresh", "sites_known_fresh", "obs_week_start", "obs_week_end",
           "refreshed_platform", "source_pull", "note"]
# platforms the nationwide pull actually re-reads (publish seat counts). Everything else is
# unknown-by-design (SportsEngine, My Gym, web_discovery, LeadConnector).
REFRESHED = ["activenet", "iclasspro", "jackrabbit", "daxko", "teamunify", "pike13", "unleashed"]
NOT_REFRESHED = {}  # unleashed joined the weekly refresh on 2026-11-30 (weekly_class_reservations)
NULL_BY_DESIGN = ["sportsengine", "mygym", "web_discovery", "leadconnector"]
KEY = ("date", "platform")
NEW_NOTES = {}  # filled from --note "YYYY-MM-DD=text" on the command line


def obs_week(date):
    """Mon-Sun week (America/Chicago) that contains `date`."""
    from datetime import date as D, timedelta
    d = D.fromisoformat(date)
    mon = d - timedelta(days=d.weekday())
    return mon.isoformat(), (mon + timedelta(days=6)).isoformat()


def read_log():
    if not LOG_CSV.exists():
        return []
    with open(LOG_CSV, newline="") as f:
        return list(csv.DictReader(f))


def convert(src_row, src_dir):
    p = src_row["platform"]
    ws, we = obs_week(src_row["date"])
    note = (src_row.get("stamp_note") or "").strip()
    if p in NULL_BY_DESIGN and not note:
        note = "unknown by design (no public seat counts) — null, never 0"
    return {
        "date": src_row["date"], "platform": p,
        "sites_known": int(src_row["n_known"]), "sites_total": int(src_row["n_total"]),
        "coverage_pct": float(src_row["pct_known"]),
        # unknown is never 0: no known sites -> blank/null, not "0 enrolled"
        "enrolled_total": int(src_row["enrolled_total_known"]) if int(src_row["n_known"]) else "",
        "enrolled_total_fresh": int(src_row["enrolled_total_fresh"]) if int(src_row["n_known_fresh"]) else "",
        "sites_known_fresh": int(src_row["n_known_fresh"]),
        "obs_week_start": ws, "obs_week_end": we,
        # "yes" only when this pull produced at least one real (fresh) read; a failed pull is "no"
        "refreshed_platform": ("yes" if int(src_row["n_known_fresh"]) > 0 else "no") if p in REFRESHED else ("n/a" if p == "ALL" else "no"),
        "source_pull": src_dir, "note": note,
    }


def write_all(rows):
    with open(LOG_CSV, "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=COLUMNS)
        w.writeheader()
        w.writerows(rows)
    dates = sorted({r["date"] for r in rows})
    def typed(r):
        o = dict(r)
        for k in ("sites_known", "sites_total", "sites_known_fresh"):
            o[k] = int(o[k])
        for k in ("enrolled_total", "enrolled_total_fresh"):
            o[k] = None if o[k] in ("", None) else int(o[k])
        o["coverage_pct"] = float(o["coverage_pct"])
        return o
    # Notes are append-only too: keep every note already in the log JSON, add seeds only if missing.
    seed_notes = {
        "2026-10-10": "Seeded from Intel Snatcher's enrollment_log_rows.csv (rebuilt from the 2026-11-25 pre-pull snapshot, i.e. the shipped 2026-10-10 state).",
        "2026-11-25": "Nationwide pull, Thanksgiving week: more ActiveNet/Daxko sites had nothing scheduled and kept their prior value + stamp (counted in enrolled_total, not in enrolled_total_fresh). Jackrabbit feed format + next-season rows were fixed before this pull.",
        "2026-11-30": "Nationwide pull 2026-11-30 (obs week 11-30→12-06): 631 sites fresh (627 prior). ActiveNet −1,006 known (Chicago Park District winter-registration turnover); Pike13 152→286 (prior window spanned Thanksgiving); Jackrabbit 517374 kept prior value+stamp (current term not listed in public feed); Jackrabbit end-date column bug fixed (no numeric change).",
    }
    existing_notes = {}
    if LOG_JSON.exists():
        try:
            existing_notes = json.loads(LOG_JSON.read_text()).get("notes") or {}
        except Exception:
            existing_notes = {}
    notes = dict(existing_notes)
    for k, v in seed_notes.items():
        notes.setdefault(k, v)
    for k, v in NEW_NOTES.items():
        if k in notes and notes[k] != v:
            notes[k] = notes[k] + " | " + v
        else:
            notes.setdefault(k, v)
    payload = {
        "schema": "marketintel.enrollment_log.v1",
        "append_only": True,
        "tz": "America/Chicago",
        "columns": COLUMNS,
        "definitions": {
            "sites_known": "sites with real enrollment: enrolled non-null AND not a 0-enrolled/0-capacity placeholder",
            "sites_total": "all sites on that platform (unknown stays in the denominator)",
            "coverage_pct": "sites_known / sites_total",
            "enrolled_total": "sum of enrolled over known sites only (unknown is never counted as 0); includes rows carried from an earlier stamp",
            "enrolled_total_fresh": "sum of enrolled over known sites re-read in that date's pull (stamped that date)",
            "ALL": "all platforms, all sites",
        },
        "refreshed_platforms": REFRESHED,
        "not_refreshed": NOT_REFRESHED,
        "unknown_by_design": NULL_BY_DESIGN,
        "dates": dates,
        "notes": dict(sorted(notes.items())),
        "rows": [typed(r) for r in rows],
    }
    LOG_JSON.write_text(json.dumps(payload, indent=1) + "\n")
    DASH_JSON.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(LOG_JSON, DASH_JSON)


def main(src):
    src = Path(src).resolve()
    src_dir = str(src.parent.relative_to(ROOT)) if ROOT in src.parents else str(src.parent)
    existing = read_log()
    have = {(r["date"], r["platform"]): r for r in existing}
    incoming = []
    with open(src, newline="") as f:
        for r in csv.DictReader(f):
            incoming.append(convert(r, src_dir))
    added, conflicts = [], []
    for r in incoming:
        k = (r["date"], r["platform"])
        if k in have:
            old = have[k]
            for c in ("sites_known", "sites_total", "enrolled_total", "enrolled_total_fresh"):
                if str(old[c] or "") != str(r[c] if r[c] != "" else ""):
                    conflicts.append((k, c, old[c], r[c]))
        else:
            have[k] = r; added.append(r)
    if conflicts:
        print("REFUSING: incoming rows differ from already-logged history (append-only):")
        for c in conflicts[:20]:
            print("  ", c)
        sys.exit(2)
    rows = existing + added          # existing rows keep their position; new rows go at the end
    write_all(rows)
    print(f"log rows: {len(existing)} existing + {len(added)} appended = {len(rows)}")


if __name__ == "__main__":
    args = sys.argv[1:]
    for a in [a for a in args if a.startswith("--note=")]:
        d, _, t = a[len("--note="):].partition("=")
        NEW_NOTES[d] = t
    args = [a for a in args if not a.startswith("--note=")]
    if len(args) != 1:
        sys.exit(__doc__)
    main(args[0])
