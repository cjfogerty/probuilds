# Unleashed refresh progress — 2026-12-07 (America/Chicago)

- obs week: 2026-12-07 → 2026-12-13 (Mon–Sun CT), metric: **weekly class reservations**
- history snapshot (pre-pull, read-only): `data/wave2/history/2026-12-07_unleashed_refresh_pre_pull/`
- fold applied: **True** (no git commit; no pings)
- sites targeted: 1083; folded: **1083**; kept prior: 0
- Unleashed coverage: 379/1083 known (113526 reservations, week 2026-11-30..2026-12-06) → 381/1083 known (112536 reservations, 1083 stamped this week)

## Per-brand vs prior week (Nov 30–Dec 6)

| brand | total | known prior | res prior | mean prior | known now | res now | mean now | fresh | kept prior | fill now |
|---|---|---|---|---|---|---|---|---|---|---|
| The Little Gym | 348 | 294 | 104188 | 369.5 | 296 | 103411 | 364.1 | 348 | 0 | 54.0 |
| Premier Martial Arts | 308 | 79 | 9147 | 130.7 | 79 | 8948 | 131.6 | 308 | 0 | 26.1 |
| Urban Air | 242 | 0 | 0 | None | 0 | 0 | None | 242 | 0 | None |
| Snapology | 185 | 6 | 191 | 31.8 | 6 | 177 | 35.4 | 185 | 0 | 9.8 |

## Top movers (sites with both prior and today reservations)

- The Little Gym `82282908-1505-4256-adba-98a3e61aebde` Durham, NC: 757 → 613 (-144)
- The Little Gym `9c43ab06-6cb9-42ef-a3b6-a019ac958cc8` Chesapeake, VA: 605 → 488 (-117)
- Premier Martial Arts `ff300cb3-a460-42f2-8517-b06eb4cac231` Park Ridge, NJ: 107 → 0 (-107)
- The Little Gym `8de777c1-c23a-414e-854c-df538ad54006` Virginia Beach, VA: 690 → 586 (-104)
- The Little Gym `4e3e1f13-9097-4afd-882c-d675e033642c` Stone Oak, TX: 533 → 604 (+71)
- The Little Gym `77a47fef-217e-4d37-9874-7f926f9cb697` Pittsburgh-North Hills, PA: 536 → 469 (-67)
- The Little Gym `ac43d362-2700-4c48-bc93-5d8974072d0f` Middleton, WI: 532 → 470 (-62)
- The Little Gym `903094c9-fbed-49e1-9639-2ace406636e2` Sarasota, FL: 396 → 340 (-56)
- The Little Gym `6e45bab1-0d14-4822-b797-1f72accde2a7` Colorado Springs, CO: 616 → 562 (-54)
- The Little Gym `85938360-2e9a-48d0-b1f0-b17c38f1807f` Winchester, VA: 507 → 560 (+53)
- The Little Gym `b7fc0032-ee24-444f-918f-7ce3ad375892` Pittsburgh-South Hills, PA: 578 → 628 (+50)
- The Little Gym `889e4bf1-6356-46bb-8757-54975b0a1fef` North Fort Worth, TX: 391 → 344 (-47)
- The Little Gym `47f48d56-2a11-48a5-8bad-ee579b960644` Westminster, CO: 938 → 985 (+47)
- The Little Gym `d39f7274-c6ab-4422-8304-408d0fac028c` Fort Collins/Timnath, CO: 452 → 406 (-46)
- The Little Gym `5f01c69d-792f-4ca9-b648-381cd59e145e` Lake Charles, LA: 221 → 262 (+41)

## Anomalies (0)

- none

## Kept prior (0) — failed or not pulled

- none

## Method notes

- Window is explicitly 2026-12-07..2026-12-13 (one week). week_window(0) on a Monday would have pulled next week.
- Public Unleashed calendar only: reservationCount + availableSlots. No products/prices pulled. No unique-kids field exists.
- Swim brands (Water Wings and any swim) excluded. Class 101 and Sylvan are in the API but not in the unified file, so they were not pulled into the fold.
- New API parks not already in the unified file are recorded in raw output and not added.
- 0-class (ok_no_classes) sites are folded as enrolled=null (unknown), never 0, and are stamped this week.
- Failed calendar requests keep prior values and their prior obs-week stamp.

