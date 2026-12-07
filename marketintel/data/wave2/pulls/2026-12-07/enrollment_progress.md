# Enrollment refresh progress — 2026-12-07 (America/Chicago)

- obs week: 2026-12-07 → 2026-12-13 (Mon–Sun CT)
- history snapshot (pre-pull, read-only): `data/wave2/history/2026-12-07_enrollment_refresh_pre_pull/`
- fold applied: **True** (no git commit; no pings)
- sites targeted: 763; touched (folded): **438**; enrolled_sum (touched): 104576

## Coverage cut — enrolled-known vs total sites (after fold)

known = enrolled non-null AND not a 0-enrolled/0-capacity placeholder; unknown (null) counts in the denominator, never as 0; fresh = folded from the 2026-12-07 pull

| platform | total | known | % known | fresh 12-07 | % fresh | prior-stamp known | 0/0 placeholder | unknown (null) | note |
|---|---|---|---|---|---|---|---|---|---|
| sportsengine | 6096 | 0 | 0.0% | 0 | 0.0% | 0 | 0 | 6096 | null enroll by design (no public seats) |
| unleashed | 1083 | 379 | 35.0% | 0 | 0.0% | 379 | 0 | 704 | not in this refresh's scope (prior stamp) |
| web_discovery | 561 | 0 | 0.0% | 0 | 0.0% | 0 | 0 | 561 | null enroll by design (no public seats) |
| activenet | 327 | 318 | 97.2% | 113 | 34.6% | 205 | 9 | 0 |  |
| mygym | 174 | 0 | 0.0% | 0 | 0.0% | 0 | 0 | 174 | null enroll by design (no public seats) |
| iclasspro | 173 | 173 | 100.0% | 167 | 96.5% | 6 | 0 | 0 |  |
| jackrabbit | 100 | 100 | 100.0% | 99 | 99.0% | 1 | 0 | 0 |  |
| daxko | 81 | 70 | 86.4% | 20 | 24.7% | 50 | 0 | 11 |  |
| teamunify | 65 | 38 | 58.5% | 0 | 0.0% | 38 | 22 | 5 |  |
| pike13 | 17 | 5 | 29.4% | 5 | 29.4% | 0 | 12 | 0 |  |
| leadconnector | 5 | 0 | 0.0% | 0 | 0.0% | 0 | 0 | 5 | null enroll by design (no public seats) |
| **all** | 8682 | 1083 | **12.5%** | 404 | **4.7%** | 679 | 43 | 7556 | |

## Per-platform pull status

- **iclasspro**: ok=167, ok_no_lesson_classes=3, probe_frozen=2, swim_dominated=1
- **jackrabbit**: current_term_not_listed=1, ok=99
- **pike13**: ok=17
- **teamunify**: not_pulled=41, not_returned:kept=1, not_returned:not_found=3, ok=20
- **activenet**: current_term_not_listed=148, no_activities_today=64, ok=115
- **daxko**: current_term_not_listed=31, no_offerings_today=18, ok=32

## enrolled_sum by platform (before = history snapshot → after)

| platform | before | after |
|---|---|---|
| activenet | 18946 | 18499 |
| daxko | 1696 | 1674 |
| iclasspro | 78569 | 76614 |
| jackrabbit | 20477 | 20414 |
| leadconnector | 0 | 0 |
| mygym | 0 | 0 |
| pike13 | 286 | 281 |
| sportsengine | 0 | 0 |
| teamunify | 7033 | 7033 |
| unleashed | 113526 | 113526 |
| web_discovery | 0 | 0 |

## Top 10 movers (sites with both prior and today)

- iclasspro `crenshaws:1` Crenshaw Athletic Club: 1257 → 508 (-749)
- iclasspro `umdgc:1` UMDGC - Upper Merion Dance & Gymnastics Center: 1477 → 803 (-674)
- activenet `activenet:mecklenburgparks:david_b_waymer_rec_ctr` David B. Waymer Rec Ctr: 774 → 310 (-464)
- activenet `activenet:elmhurstparks:185_n_industrial_drive` 185 N. Industrial Drive: 533 → 872 (+339)
- jackrabbit `526824` Premier gymnastics Glen Ellyn: 501 → 703 (+202)
- jackrabbit `507893` Viking Gymnastics Club: 2318 → 2132 (-186)
- jackrabbit `44902` Reflex Gymnastics: 908 → 777 (-131)
- activenet `activenet:chicagoparkdistrict:jefferson_memorial_park` Jefferson Memorial Park: 120 → 0 (-120)
- iclasspro `goldmedallevittown:1` Gold Medal Gymnastics Levittown: 741 → 636 (-105)
- jackrabbit `513880` Apex Gymnastics Of Almaden: 57 → 162 (+105)

## Method notes

- ICP: OPENINGS_CAP=40, level key levelId|level|name[:40]; seat floor follows each site's original fold lineage (floor 8 where prior billing_notes say 'floor', else floor 1 = wave2_pull) so deltas are like-for-like (validated: median |Δ| 24/27 vs 178/59 mismatched). Current-session filter = next occurrence ≤ 2026-12-21 and not ended before obs start (ICP startDate is the rolling next occurrence, so a strict Mon–Sun filter on a Saturday drops most classes; future-season rows such as UMDGC still drop). Per site `alt_floor8_current_session` and `legacy_wave2` are kept in enroll_iclasspro.json.
- ICP floor-1 sites are volatile: capacity = max openings seen per level, so class counts can hold while capacity swings (e.g. jumpgym 600→145, houstongymnastics 1056→522). Treat single-pull ICP movers as model noise until a second pull confirms.
- JR: org-wide observed max, openings multi-day max / cap 80; swim rows dropped; NEW term filter keeps lowest-numbered term when a feed lists ≥2 (Fall 1/Fall 2) — hit 517374, 504897, 507153.
- Pike13: maximum_clients − capacity_remaining, window 2026-12-07..12-14.
- TeamUnify: slotRegister / maxLimit, ≥90000 = unlimited; multi-location teams stay null.
- Daxko: N out of M spots, sum per branch. ActiveNet: already_enrolled + total_open, date_after=2026-12-07.
- GHL/LeadConnector: skipped — widgets only expose trial appointment slots; Boyer cap stays null.
- Rows not refreshed (errors / no activities / zero classes) keep prior values AND prior obs-week stamp.

## 2026-12-07 run notes (collector: scripts/enrollment_refresh_2026_12_07.py; fold: scripts/fold_enrollment_refresh_2026_12_07.py; summary: scripts/write_enrollment_summary_2026_12_07.py; Unleashed: scripts/pull_unleashed_2026_12_07.py --from 2026-12-07 --to 2026-12-13 + scripts/fold_unleashed_refresh_2026_12_07.py)

- Scope: 763 sites on the six public-seat platforms (ICP 173, JR 100, Pike13 17, TU 65, Daxko 81, ActiveNet 327) + 1,083 Unleashed sites (TLG 348, PMA 308, Urban Air 242, Snapology 185). Class 101 (106 API parks) and Sylvan (644 API parks) have no rows in sites_unified_v2.json, so they were not pulled/folded (park lists saved as reference only in pulls/2026-12-07_unleashed/raw/). Water Wings skipped (swim).
- History snapshots (new, read-only): history/2026-12-07_enrollment_refresh_pre_pull (dated copy scripts/snapshot_enrollment_history_2026_12_07.py, stale "2026-10-10" labels fixed) and history/2026-12-07_unleashed_refresh_pre_pull (scripts/snapshot_unleashed_history_2026_12_07.py). No earlier snapshot touched.
- TeamUnify/GoMotion FAILED: marketingService.getRegistrableClasses returns HTTP 500 {"code":"UNDEFINED"} for every valid payload (getProgramTree still 200). The stock fetch_classes() turns a non-200 into [] => a "kept" team with 0 classes => enrolled 0 folded over real values (first attempt did this for INKAC/azfcg; quarantined in logs/enroll_teamunify.v1_getRegistrableClasses_500_folds_as_zero.json). Dated collector now raises on failure (2 tries), so 38 class-bearing aliases are collector errors and keep prior value + 11-30 stamp. 20 "ok" TU rows are the same 0/null-capacity placeholders as last week (teams with no program ids). Retry loop started 06:08 CST, stopped 06:33 CST on request; final manual probe 06:32 CST still HTTP 500 (logs/tu_retry.log). TU stays failures with prior values + 11-30 stamps; it will go stale next Monday if not fixed.
- ActiveNet current-term guard (new, mirrors last week's JR guard): Chicago Park District dropped the Sep-Dec fall session from the public list this week; 148 sites (120 CPD) list only Winter 2027 activities (start >= 2027-01, already_enrolled ~0). <10% of rows overlapping 12-07..12-13 => status current_term_not_listed, enrolled null in the pull, fold keeps prior + prior stamp (all-rows/window-only figures kept in enroll_activenet.json). Without the guard ActiveNet enrolled would have folded 18,946 -> ~10.8k of fake drop. Pre-guard copy: logs/enroll_activenet.pre_term_guard.json. Borderline sites just above 10% still folded (e.g. CPD jefferson_memorial_park 120 -> 0 at 1/8 rows current; chicago_women_s_park 62 -> 0).
- Daxko current-term guard (same rule): YMCA branches now list mostly Winter 2027 sessions ("Jan 04, 2027 - Feb 21, 2027") with early N-of-M; 31 branches tripped it (kept prior). Pre-guard copy: logs/enroll_daxko.pre_term_guard.json. The guard was added after a first fold pass; the four unified files were restored byte-identical (md5 checked vs the pre-pull snapshot) from the pre_enroll_refresh backups and both folds re-applied. First-pass outputs kept in logs/v1_first_pass_pre_daxko_guard/ and ../2026-12-07_unleashed/logs/v1_first_pass/. NOTE: history/2026-12-07_unleashed_refresh_pre_pull was taken between the two passes, so its NON-Unleashed Daxko rows reflect the unguarded first pass; its Unleashed rows (the only ones the Unleashed fold reads) are identical either way.
- ICP: 167 ok / 3 ok_no_lesson_classes / 2 probe_frozen / 1 swim_dominated (last week 168/4/1/0); recompute_iclasspro applied (floor lineage 91 floor-1 / 80 floor-8). 167 sites both weeks: median |delta| 9; 77,059 -> 75,104. Movers crenshaws 1257 -> 508 (94 -> 49 current-session classes) and umdgc 1477 -> 803 (281 -> 154) — 14-day horizon now reaches 12-21 (holiday break schedules); treat as model noise until confirmed.
- JR: 517374 still current_term_not_listed (kept prior + 11-23 stamp). Pike13 286 -> 281.
- Shape check (logs/shape_pre_fold.json vs logs/shape_post_fold.json): identical row counts, key sets, identity (platform, park_id, brand_id), price/Est.$ fields; mygym rows brand_id='mygym'; all JR brand_ids jr_-prefixed (8 multi-org rows use jr_{brand}, pre-existing).
- Unleashed: explicit window 2026-12-07..2026-12-13 (week_window(0) on a Monday = next week; not used). 0 request errors; metric weekly_class_reservations on all 1,083 rows; 0-class sites null, never 0.
