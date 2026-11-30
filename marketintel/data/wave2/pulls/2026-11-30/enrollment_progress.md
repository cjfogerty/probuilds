# Enrollment refresh progress — 2026-11-30 (America/Chicago)

- obs week: 2026-11-30 → 2026-12-06 (Mon–Sun CT)
- history snapshot (pre-pull, read-only): `data/wave2/history/2026-11-30_enrollment_refresh_pre_pull/`
- fold applied: **True** (no git commit; no pings)
- sites targeted: 763; touched (folded): **665**; enrolled_sum (touched): 122970

## Coverage cut — enrolled-known vs total sites (after fold)

known = enrolled non-null AND not a 0-enrolled/0-capacity placeholder; unknown (null) counts in the denominator, never as 0; fresh = folded from the 2026-11-30 pull

| platform | total | known | % known | fresh 11-30 | % fresh | prior-stamp known | 0/0 placeholder | unknown (null) | note |
|---|---|---|---|---|---|---|---|---|---|
| sportsengine | 6096 | 0 | 0.0% | 0 | 0.0% | 0 | 0 | 6096 | null enroll by design (no public seats) |
| unleashed | 1083 | 375 | 34.6% | 0 | 0.0% | 375 | 708 | 0 | not in this refresh's scope (prior stamp) |
| web_discovery | 561 | 0 | 0.0% | 0 | 0.0% | 0 | 0 | 561 | null enroll by design (no public seats) |
| activenet | 327 | 318 | 97.2% | 287 | 87.8% | 31 | 9 | 0 |  |
| mygym | 174 | 0 | 0.0% | 0 | 0.0% | 0 | 0 | 174 | null enroll by design (no public seats) |
| iclasspro | 173 | 173 | 100.0% | 168 | 97.1% | 5 | 0 | 0 |  |
| jackrabbit | 100 | 100 | 100.0% | 99 | 99.0% | 1 | 0 | 0 |  |
| daxko | 81 | 68 | 84.0% | 37 | 45.7% | 31 | 0 | 13 |  |
| teamunify | 65 | 38 | 58.5% | 35 | 53.8% | 3 | 22 | 5 |  |
| pike13 | 17 | 5 | 29.4% | 5 | 29.4% | 0 | 12 | 0 |  |
| leadconnector | 5 | 0 | 0.0% | 0 | 0.0% | 0 | 0 | 5 | null enroll by design (no public seats) |
| **all** | 8682 | 1077 | **12.4%** | 631 | **7.3%** | 446 | 751 | 6854 | |

## Per-platform pull status

- **iclasspro**: ok=168, ok_no_lesson_classes=4, probe_frozen=1
- **jackrabbit**: current_term_not_listed=1, ok=99
- **pike13**: ok=17
- **teamunify**: not_returned:kept=3, not_returned:not_found=3, ok=59
- **activenet**: no_activities_today=38, ok=289
- **daxko**: no_offerings_today=28, ok=53

## enrolled_sum by platform (before = history snapshot → after)

| platform | before | after |
|---|---|---|
| activenet | 19952 | 18946 |
| daxko | 1675 | 1696 |
| iclasspro | 78534 | 78569 |
| jackrabbit | 20478 | 20477 |
| leadconnector | 0 | 0 |
| mygym | 0 | 0 |
| pike13 | 152 | 286 |
| sportsengine | 0 | 0 |
| teamunify | 7043 | 7033 |
| unleashed | 102060 | 102060 |
| web_discovery | 0 | 0 |

## Top 10 movers (sites with both prior and today)

- iclasspro `warriortechocr:1` Warrior Tech OCR: 158 → 451 (+293)
- iclasspro `umdgc:1` UMDGC - Upper Merion Dance & Gymnastics Center: 1187 → 1477 (+290)
- activenet `activenet:chicagoparkdistrict:peterson_gymnastics_ctr` Peterson Gymnastics Ctr: 1011 → 858 (-153)
- iclasspro `goldmedalcentereach:1` Gold Medal Gymnastics Centereach: 1598 → 1468 (-130)
- activenet `activenet:chicagoparkdistrict:morgan_park_sports_ctr` Morgan Park Sports Ctr: 967 → 848 (-119)
- activenet `activenet:chicagoparkdistrict:harrison_gymnastics_ctr` Harrison Gymnastics Ctr: 408 → 313 (-95)
- pike13 `freespiritbend` Free Spirit Yoga Ninja Play - Bend: 115 → 204 (+89)
- activenet `activenet:chicagoparkdistrict:humboldt_park` Humboldt Park: 79 → 0 (-79)
- jackrabbit `507644` Barron Sports — South County Gym: 792 → 870 (+78)
- jackrabbit `507893` Viking Gymnastics Club: 2395 → 2318 (-77)

## Method notes

- ICP: OPENINGS_CAP=40, level key levelId|level|name[:40]; seat floor follows each site's original fold lineage (floor 8 where prior billing_notes say 'floor', else floor 1 = wave2_pull) so deltas are like-for-like (validated: median |Δ| 24/27 vs 178/59 mismatched). Current-session filter = next occurrence ≤ 2026-12-14 and not ended before obs start (ICP startDate is the rolling next occurrence, so a strict Mon–Sun filter on a Saturday drops most classes; future-season rows such as UMDGC still drop). Per site `alt_floor8_current_session` and `legacy_wave2` are kept in enroll_iclasspro.json.
- ICP floor-1 sites are volatile: capacity = max openings seen per level, so class counts can hold while capacity swings (e.g. jumpgym 600→145, houstongymnastics 1056→522). Treat single-pull ICP movers as model noise until a second pull confirms.
- JR: org-wide observed max, openings multi-day max / cap 80; swim rows dropped; NEW term filter keeps lowest-numbered term when a feed lists ≥2 (Fall 1/Fall 2) — hit 517374, 504897, 507153.
- Pike13: maximum_clients − capacity_remaining, window 2026-11-30..12-07.
- TeamUnify: slotRegister / maxLimit, ≥90000 = unlimited; multi-location teams stay null.
- Daxko: N out of M spots, sum per branch. ActiveNet: already_enrolled + total_open, date_after=2026-11-30.
- GHL/LeadConnector: skipped — widgets only expose trial appointment slots; Boyer cap stays null.
- Rows not refreshed (errors / no activities / zero classes) keep prior values AND prior obs-week stamp.

## 2026-11-30 run notes (collector: scripts/enrollment_refresh_2026_11_30.py; fold: scripts/fold_enrollment_refresh_2026_11_30.py; summary: scripts/write_enrollment_summary_v2.py)

- Scope: 763 sites on the six public-seat platforms in data/sites_unified_v2.json (ICP 173, JR 100, Pike13 17, TU 65, Daxko 81, ActiveNet 327) — not ~1,850.
- Coverage: 1077/8682 = 12.4% known (unchanged vs 11-25's 1077); fresh this pull 631 (7.3%) vs 627 last week. Enrolled known total 229,894 → 229,067 (−827, mostly ActiveNet Chicago Park District winter-registration turnover: capacity up, already_enrolled down).
- Jackrabbit fix 1 (header bug): the end-date column was located with `"end" in header`, which first matches **Gender** (col 5), so `ends` was always blank and only the starts side of the date window ever applied (also true on 11-25). Now matches the word `ends`. No row ended before 11-30 this week, so numbers are unchanged by this fix.
- Jackrabbit fix 2 (current term not listed): 517374 dropped its current Fall 2 2026 classes from the public feed; it now lists Winter 2027 (490 rows) + ~30 December one-offs. The date window kept 20/528 rows → 3 enrolled / 36 cap (was 1292/1809). New guard: if the window keeps <10% of rows, status `current_term_not_listed`, enrolled null in the pull (window-only figures kept as `window_only_*`), fold keeps prior value + prior 11-25 stamp. Pre-fix run kept in logs/enroll_jackrabbit.v1_gender_end_col_no_term_guard.json (+ .log). Only 517374 tripped it (next lowest 33%).
- iClassPro: initial pass used the default floor 8, then `recompute_iclasspro` applied the 10-10 seat-floor lineage (91 floor-1 / 81 floor-8; pre-recompute copy in logs/). 168 sites both weeks: median |Δ| 4; sum 77,262 → 77,297. Movers warriortechocr 158→451 (back toward 10-10's 484) and umdgc 1187→1477 (219→281 current-session classes within the 14-day rolling window) — treat as model noise until confirmed.
- Pike13 152 → 286: last week's window (11-25..12-02) spanned Thanksgiving; freespiritbend 115→204, fimgym 7→29, fimgym2 21→44. 12/17 still 0/0 schedule-only.
- Daxko: 28 orgs/branches with no offerings dated ≥ 2026-11-30 (27 last week); 16 ok rows are price-only (no N-of-M) → kept prior. ActiveNet: 38 no_activities (43 last week).
- No collector errors on any platform. Fetch-module OUT_DIRs redirected to pulls/2026-11-30/module_state.
- brand_id: unchanged — 174 mygym rows = `mygym`; all 100 JR rows = `jr_{org}`. Standing brief says `jackrabbit_{org}`; NOT mass-renamed (JR_BRAND_PREFIX in the fold is the one switch).
- write_enrollment_summary.py (11-25 behaviour) left untouched; parametrized copy write_enrollment_summary_v2.py takes `<date> <hist> <obs_start> <obs_end> <baseline_date>`; baseline is now the 11-25 pull (pre-pull snapshot).
- Known cosmetic: snapshot_enrollment_history.py hardcodes "latest fold stamp 2026-10-10"/prior_enrollment_as_of 2026-10-10 in snapshot_meta/SNAPSHOT.md text; the 11-30 snapshot (read-only) carries that stale label — the data inside is the post-11-25 state (known 1077, enrolled 229,894).
