#!/usr/bin/env python3
"""
null_unleashed_est.py — null the Est.$ fields of Unleashed-family sites at source.

Unleashed (The Little Gym, Premier Martial Arts, Snapology, Urban Air) stores weekly
class RESERVATIONS, so reservations x price x 12 is not tuition. Their est_monthly_rev /
est_annual_rev / est_weekly_rev are set to null (unknown, never 0) in the LATEST snapshot
of dashboard/data/sites.js and dashboard/data/sites.json. Keeps the {meta, snapshots}
wrapper and the exact byte serialization. Older snapshots (history) are never touched.
Idempotent. build_markets.py excludes these sites on its own either way.

    python3 scripts/null_unleashed_est.py [--root .] [--dry-run]
"""
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_markets import est_excluded  # noqa: E402

EST_FIELDS = ("est_monthly_rev", "est_annual_rev", "est_weekly_rev")


def process(path, dry):
    raw = Path(path).read_text(encoding="utf-8")
    i = raw.index("{")
    head, body = raw[:i], raw[i:]
    tail = ""
    if body.rstrip().endswith(";"):
        j = body.rstrip().rindex(";")
        body, tail = body[:j], body[j:]
    doc = json.loads(body)
    if not isinstance(doc, dict) or "snapshots" not in doc:
        sys.exit(f"{path}: must stay the wrapped {{meta, snapshots}} shape")
    sites = doc["snapshots"][-1]["sites"]
    n = usd = 0
    for s in sites:
        if est_excluded(s):
            hit = False
            for f in EST_FIELDS:
                if s.get(f) is not None:
                    if f == "est_annual_rev":
                        n += 1
                        usd += s[f]
                    s[f] = None
                    hit = True
    if not dry:
        Path(path).write_text(head + json.dumps(doc, separators=(",", ":"), allow_nan=False) + tail,
                              encoding="utf-8")
    return n, usd


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=str(Path(__file__).resolve().parent.parent))
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    for name in ("sites.js", "sites.json"):
        n, usd = process(Path(a.root) / "dashboard" / "data" / name, a.dry_run)
        print(f"{name}: nulled est_* on {n} Unleashed sites (${usd:,.2f} est_annual_rev)"
              + (" [dry run]" if a.dry_run else ""))
