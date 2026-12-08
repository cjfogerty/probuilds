#!/usr/bin/env python3
"""
null_unleashed_est.py — null / recompute the Est.$ of Unleashed-family rows at source.

Unleashed (The Little Gym, Premier Martial Arts, Snapology, Urban Air) stores weekly
class RESERVATIONS, so reservations x price x 12 is not tuition. Their Est.$ fields are
set to null (unknown, never 0) and the metro Est. aggregate is recomputed without them.

Files handled (each only if present; every write keeps the file's own byte format):
  * site rows, LATEST snapshot only, of
      dashboard/data/sites.js, dashboard/data/sites.json   (already null on live ca35804 -> no-op)
      data/wave2/sites.js                                   (finalize's copy of sites.js; was stale)
    (est_monthly_rev, est_annual_rev, est_weekly_rev)
  * brand rows of dashboard/data/brands.json and data/wave2/brands.json
    (every field whose name starts with "est")
  * metro rows of dashboard/data/metros.json (and metros.js if it exists):
      est_annual_rev = sum of est_annual_rev of the non-Unleashed sites whose `metro` is that
      metro, read from dashboard/data/sites.json (null when none; sites with no metro label
      are not in any metro row)

meta.brands inside sites.js / sites.json is NOT touched (sites.json must stay byte-identical;
no page reads it when brands.json loads). Older snapshots, history folders and pull folders are
never touched. Idempotent. Ends by running the loud guard (build_markets.check_est_source_files).

    python3 scripts/null_unleashed_est.py [--root .] [--dry-run]
"""
import argparse
import json
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_markets import est_excluded, check_est_source_files  # noqa: E402

SITE_EST_FIELDS = ("est_monthly_rev", "est_annual_rev", "est_weekly_rev")


def read_doc(path):
    raw = Path(path).read_text(encoding="utf-8")
    i = min([k for k in (raw.find("{"), raw.find("[")) if k >= 0])
    head, body = raw[:i], raw[i:]
    tail = ""
    stripped = body.rstrip()
    if stripped.endswith(";"):
        j = stripped.rindex(";")
        body, tail = body[:j], body[j:]
    return head, json.loads(body), tail


def write_doc(path, head, doc, tail):
    Path(path).write_text(head + json.dumps(doc, separators=(",", ":"), allow_nan=False) + tail,
                          encoding="utf-8")


def is_unleashed_brand_row(b):
    return est_excluded({"platform": b.get("platform"), "brand": b.get("name")})


def sites_of(doc):
    return doc["snapshots"][-1]["sites"]


def do_sites(path, dry):
    head, doc, tail = read_doc(path)
    if not isinstance(doc, dict) or "snapshots" not in doc:
        sys.exit(f"{path}: must stay the wrapped {{meta, snapshots}} shape")
    n = usd = 0
    for s in sites_of(doc):
        if est_excluded(s):
            for f in SITE_EST_FIELDS:
                if s.get(f) is not None:
                    if f == "est_annual_rev":
                        n += 1
                        usd += s[f]
                    s[f] = None
    if not dry:
        write_doc(path, head, doc, tail)
    return n, usd


def do_brands(path, dry):
    head, doc, tail = read_doc(path)
    if not isinstance(doc, list):
        sys.exit(f"{path}: brands.json must stay a list")
    out = []
    for b in doc:
        if is_unleashed_brand_row(b):
            for k in list(b):
                if k.startswith("est") and b[k] is not None:
                    out.append((b.get("name"), k, b[k]))
                    b[k] = None
    if not dry:
        write_doc(path, head, doc, tail)
    return out


def recompute_metro_est(sites, metros):
    acc, cnt = defaultdict(float), defaultdict(int)
    for s in sites:
        if est_excluded(s) or s.get("est_annual_rev") is None:
            continue
        m = (s.get("metro") or "").strip()
        if m:
            acc[m] += s["est_annual_rev"]
            cnt[m] += 1
    changes = []
    for r in metros:
        new = round(acc[r["metro"]], 2) if cnt[r["metro"]] else None
        if r.get("est_annual_rev") != new:
            changes.append((r["metro"], r.get("est_annual_rev"), new))
            r["est_annual_rev"] = new
    return changes


def do_metros(path, sites, dry):
    head, doc, tail = read_doc(path)
    if not isinstance(doc, list):
        sys.exit(f"{path}: metros.json must stay a list")
    ch = recompute_metro_est(sites, doc)
    if not dry:
        write_doc(path, head, doc, tail)
    return ch


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=str(Path(__file__).resolve().parent.parent))
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    root = Path(a.root).resolve()
    D = root / "dashboard" / "data"
    tag = " [dry run]" if a.dry_run else ""

    for p in (D / "sites.js", D / "sites.json", root / "data/wave2/sites.js"):
        if p.exists():
            n, usd = do_sites(p, a.dry_run)
            print(f"{p.relative_to(root)}: nulled est_* on {n} Unleashed sites (${usd:,.2f} est_annual_rev){tag}")

    for p in (D / "brands.json", root / "data/wave2/brands.json"):
        if p.exists():
            out = do_brands(p, a.dry_run)
            print(f"{p.relative_to(root)}: nulled {len(out)} Unleashed brand Est. field(s): "
                  + ", ".join(f"{n} {k} ${v:,.2f}" for n, k, v in out) + tag)

    _, sdoc, _ = read_doc(D / "sites.json")
    sites = sites_of(sdoc)
    for p in (D / "metros.json", D / "metros.js"):
        if p.exists():
            ch = do_metros(p, sites, a.dry_run)
            print(f"{p.relative_to(root)}: recomputed est_annual_rev on {len(ch)} metro(s){tag}")

    if not a.dry_run:
        errs = check_est_source_files(root)
        if errs:
            sys.exit("Unleashed Est.$ guard FAILED:\n  " + "\n  ".join(errs[:20]))
        print("guard: brands.json / metros.json / sites copies OK (no Unleashed Est.)")
