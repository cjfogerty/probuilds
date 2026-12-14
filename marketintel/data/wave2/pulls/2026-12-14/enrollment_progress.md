# Enrollment refresh progress — 2026-12-14 (America/Chicago)

- obs week: 2026-12-14 → 2026-12-20 (Mon–Sun CT)
- history snapshot (pre-pull, read-only): `data/wave2/history/2026-12-14_enrollment_refresh_pre_pull/`
- fold applied: **True** (no git commit; no pings)
- sites targeted: 763; touched (folded): **429**; enrolled_sum (touched): 103128

## Coverage cut — enrolled-known vs total sites (after fold)

known = enrolled non-null AND not a 0-enrolled/0-capacity placeholder; unknown (null) counts in the denominator, never as 0; fresh = folded from the 2026-12-14 pull

| platform | total | known | % known | fresh 12-14 | % fresh | prior-stamp known | 0/0 placeholder | unknown (null) | note |
|---|---|---|---|---|---|---|---|---|---|
| sportsengine | 6096 | 0 | 0.0% | 0 | 0.0% | 0 | 0 | 6096 | null enroll by design (no public seats) |
| unleashed | 1083 | 381 | 35.2% | 0 | 0.0% | 381 | 0 | 702 | not in this refresh's scope (prior stamp) |
| web_discovery | 561 | 0 | 0.0% | 0 | 0.0% | 0 | 0 | 561 | null enroll by design (no public seats) |
| activenet | 327 | 318 | 97.2% | 110 | 33.6% | 208 | 9 | 0 |  |
| mygym | 174 | 0 | 0.0% | 0 | 0.0% | 0 | 0 | 174 | null enroll by design (no public seats) |
| iclasspro | 173 | 173 | 100.0% | 166 | 96.0% | 7 | 0 | 0 |  |
| jackrabbit | 100 | 100 | 100.0% | 99 | 99.0% | 1 | 0 | 0 |  |
| daxko | 81 | 71 | 87.7% | 15 | 18.5% | 56 | 0 | 10 |  |
| teamunify | 65 | 38 | 58.5% | 0 | 0.0% | 38 | 22 | 5 |  |
| pike13 | 17 | 5 | 29.4% | 5 | 29.4% | 0 | 12 | 0 |  |
| leadconnector | 5 | 0 | 0.0% | 0 | 0.0% | 0 | 0 | 5 | null enroll by design (no public seats) |
| **all** | 8682 | 1086 | **12.5%** | 395 | **4.5%** | 691 | 43 | 7553 | |

## Per-platform pull status

- **iclasspro**: ok=166, ok_no_lesson_classes=4, probe_frozen=2, swim_dominated=1
- **jackrabbit**: current_term_not_listed=1, ok=99
- **pike13**: ok=17
- **teamunify**: not_pulled=41, not_returned:kept=1, not_returned:not_found=3, ok=20
- **activenet**: current_term_not_listed=149, no_activities_today=66, ok=112
- **daxko**: current_term_not_listed=42, no_offerings_today=15, ok=24

## enrolled_sum by platform (before = history snapshot → after)

| platform | before | after |
|---|---|---|
| activenet | 18499 | 19090 |
| daxko | 1674 | 1740 |
| iclasspro | 76614 | 74319 |
| jackrabbit | 20414 | 20192 |
| leadconnector | 0 | 0 |
| mygym | 0 | 0 |
| pike13 | 281 | 170 |
| sportsengine | 0 | 0 |
| teamunify | 7033 | 7033 |
| unleashed | 112536 | 112536 |
| web_discovery | 0 | 0 |

## Top 10 movers (sites with both prior and today)

- activenet `activenet:napervilleparks:fort_hill_activity_ctr` Fort Hill Activity Ctr: 900 → 207 (-693)
- activenet `activenet:chicagoparkdistrict:mcfetridge_sports_ctr` McFetridge Sports Ctr: 719 → 1322 (+603)
- iclasspro `gymspireacademy:1` Gymspire Academy: 954 → 379 (-575)
- iclasspro `ddasilverspring` DDA Silver Spring, MD: 560 → 279 (-281)
- iclasspro `gyminnykids:1` Gyminny Kids 4S Ranch: 1265 → 1009 (-256)
- iclasspro `goldmedalhuntington:1` Gold Medal Gymnastics Huntington: 1244 → 1058 (-186)
- iclasspro `gyminnykidslacosta:1` Gyminny Kids La Costa: 1158 → 990 (-168)
- iclasspro `ddaalpharetta` DDA Alpharetta, GA: 276 → 114 (-162)
- iclasspro `ddaspring` DDA Houston - Spring, TX: 356 → 195 (-161)
- iclasspro `gyminnykidscarlsbad:1` Gyminny Kids Carlsbad: 930 → 775 (-155)

## Method notes

- ICP: OPENINGS_CAP=40, level key levelId|level|name[:40]; seat floor follows each site's original fold lineage (floor 8 where prior billing_notes say 'floor', else floor 1 = wave2_pull) so deltas are like-for-like (validated: median |Δ| 24/27 vs 178/59 mismatched). Current-session filter = next occurrence ≤ 2026-12-28 and not ended before obs start (ICP startDate is the rolling next occurrence, so a strict Mon–Sun filter on a Saturday drops most classes; future-season rows such as UMDGC still drop). Per site `alt_floor8_current_session` and `legacy_wave2` are kept in enroll_iclasspro.json.
- ICP floor-1 sites are volatile: capacity = max openings seen per level, so class counts can hold while capacity swings (e.g. jumpgym 600→145, houstongymnastics 1056→522). Treat single-pull ICP movers as model noise until a second pull confirms.
- JR: org-wide observed max, openings multi-day max / cap 80; swim rows dropped; NEW term filter keeps lowest-numbered term when a feed lists ≥2 (Fall 1/Fall 2) — hit 517374, 504897, 507153.
- Pike13: maximum_clients − capacity_remaining, window 2026-12-14..12-21.
- TeamUnify: slotRegister / maxLimit, ≥90000 = unlimited; multi-location teams stay null.
- Daxko: N out of M spots, sum per branch. ActiveNet: already_enrolled + total_open, date_after=2026-12-14.
- GHL/LeadConnector: skipped — widgets only expose trial appointment slots; Boyer cap stays null.
- Rows not refreshed (errors / no activities / zero classes) keep prior values AND prior obs-week stamp.
