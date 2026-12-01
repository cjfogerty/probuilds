# Enrollment log append — skipped (append-only)

`scripts/enrollment_log_append.py` refused to write these numbers into
`data/wave2/enrollment_log.csv` because a 2026-11-30 / unleashed row already
exists from the morning nationwide refresh, when Unleashed was still
"not refreshed" (375 known, 102,060 reservations, 0 fresh, Sep 7–13 stamp).

History is append-only, so that morning row was left unchanged. The new
Unleashed figures for this follow-up pull are in
`enrollment_log_rows.csv` in this folder:

- unleashed: 379 known / 1,083 total (35.0%), enrolled_total 113,526, all 379 fresh
- metric: weekly class reservations (not unique kids)
- 0-class sites stored as null, never 0

The next weekly log append can pick this up on a new date. `freshness.json`
is the live staleness indicator and already reflects this refresh.
