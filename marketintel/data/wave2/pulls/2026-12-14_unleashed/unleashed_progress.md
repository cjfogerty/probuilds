# Unleashed refresh progress — 2026-12-14 (America/Chicago)

- obs week: 2026-12-14 → 2026-12-20 (Mon–Sun CT), metric: **weekly class reservations**
- history snapshot (pre-pull, read-only): `data/wave2/history/2026-12-14_unleashed_refresh_pre_pull/`
- fold applied: **True** (no git commit; no pings)
- sites targeted: 1083; folded: **1083**; kept prior: 0
- Unleashed coverage: 381/1083 known (112536 reservations, week 2026-12-07..2026-12-13) → 384/1083 known (113011 reservations, 1083 stamped this week)

## Per-brand vs prior week (Dec 7–Dec 13)

| brand | total | known prior | res prior | mean prior | known now | res now | mean now | fresh | kept prior | fill now |
|---|---|---|---|---|---|---|---|---|---|---|
| The Little Gym | 348 | 296 | 103411 | 364.1 | 300 | 103698 | 360.1 | 348 | 0 | 54.1 |
| Premier Martial Arts | 308 | 79 | 8948 | 131.6 | 79 | 9134 | 136.3 | 308 | 0 | 26.6 |
| Urban Air | 242 | 0 | 0 | None | 0 | 0 | None | 242 | 0 | None |
| Snapology | 185 | 6 | 177 | 35.4 | 5 | 179 | 35.8 | 185 | 0 | 9.9 |

## Top movers (sites with both prior and today reservations)

- Premier Martial Arts `9f5a59b5-42a9-44f3-85c6-7a8086bd8ca7` Corpus Christi, TX: 360 → 484 (+124)
- Premier Martial Arts `c338fa09-493f-41fd-8889-d13b509b96ec` Wichita, KS: 69 → 178 (+109)
- Premier Martial Arts `b269049b-0c1c-4c94-ad95-0e82a94b2a42` Lebanon, TN: 371 → 472 (+101)
- The Little Gym `e3af9be3-a559-4b16-a948-5e50e6610625` Avon, OH: 396 → 479 (+83)
- The Little Gym `4e3e1f13-9097-4afd-882c-d675e033642c` Stone Oak, TX: 604 → 537 (-67)
- The Little Gym `5338b4da-8dc2-4aec-8ef5-6709ef4033a4` Litchfield Park, AZ: 523 → 457 (-66)
- The Little Gym `a4cf48c7-398a-41c1-8da7-867efb514e5e` Trexlertown, PA: 328 → 384 (+56)
- The Little Gym `833b013d-a856-4719-b310-9328333ee06b` Fruit Cove, FL: 338 → 392 (+54)
- The Little Gym `fe087aee-04a7-404e-bf41-2580bbb29891` McKinney, TX: 377 → 333 (-44)
- The Little Gym `47f48d56-2a11-48a5-8bad-ee579b960644` Westminster, CO: 985 → 943 (-42)
- Premier Martial Arts `96ad7b98-cdc9-4c71-88ee-0c7cae6ea044` Doral, FL: 98 → 139 (+41)
- The Little Gym `14aa3e74-f6b7-4842-bb8e-11f8db430327` E. Brunswick, NJ: 72 → 112 (+40)
- The Little Gym `5f01c69d-792f-4ca9-b648-381cd59e145e` Lake Charles, LA: 262 → 222 (-40)
- The Little Gym `632746cc-2590-40bc-a08d-b6a004d00006` Johnston, IA: 422 → 384 (-38)
- The Little Gym `b7fc0032-ee24-444f-918f-7ce3ad375892` Pittsburgh-South Hills, PA: 628 → 591 (-37)

## Anomalies (0)

- none

## Kept prior (0) — failed or not pulled

- none

## Method notes

- Window is explicitly 2026-12-14..2026-12-20 (one week). week_window(0) on a Monday would have pulled next week.
- Public Unleashed calendar only: reservationCount + availableSlots. No products/prices pulled. No unique-kids field exists.
- Swim brands (Water Wings and any swim) excluded. Class 101 and Sylvan are in the API but not in the unified file, so they were not pulled into the fold.
- New API parks not already in the unified file are recorded in raw output and not added.
- 0-class (ok_no_classes) sites are folded as enrolled=null (unknown), never 0, and are stamped this week.
- Failed calendar requests keep prior values and their prior obs-week stamp.

