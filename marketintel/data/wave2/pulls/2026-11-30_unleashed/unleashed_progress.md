# Unleashed refresh progress — 2026-11-30 (America/Chicago)

- obs week: 2026-11-30 → 2026-12-06 (Mon–Sun CT), metric: **weekly class reservations**
- history snapshot (pre-pull, read-only): `data/wave2/history/2026-11-30_unleashed_refresh_pre_pull/`
- fold applied: **True** (no git commit; no pings)
- sites targeted: 1083; folded: **1083**; kept prior: 0
- Unleashed coverage: 375/1083 known (102060 reservations, week 2026-09-07..2026-09-13) → 379/1083 known (113526 reservations, 1083 stamped this week)

## Per-brand vs Sep 7–13

| brand | total | known Sep | res Sep | mean Sep | known now | res now | mean now | fresh | kept prior | fill now |
|---|---|---|---|---|---|---|---|---|---|---|
| The Little Gym | 348 | 291 | 92663 | 332.1 | 294 | 104188 | 369.5 | 348 | 0 | 55.7 |
| Premier Martial Arts | 308 | 80 | 9261 | 132.3 | 79 | 9147 | 130.7 | 308 | 0 | 26.7 |
| Urban Air | 242 | 0 | 0 | None | 0 | 0 | None | 242 | 0 | None |
| Snapology | 185 | 4 | 136 | 34.0 | 6 | 191 | 31.8 | 185 | 0 | 9.6 |

## Top movers (sites with both prior and today reservations)

- The Little Gym `28869840-0d93-4fab-b066-2d23ceaf5f7b` Mechanicsville, VA: 0 → 239 (+239)
- The Little Gym `8de777c1-c23a-414e-854c-df538ad54006` Virginia Beach, VA: 460 → 690 (+230)
- The Little Gym `83de7005-a647-40e6-ae29-f91d5f073954` Newton Centre, MA: 4 → 229 (+225)
- The Little Gym `5e77f841-3b83-47dc-b1ba-c513485ad485` Villanova, PA: 0 → 222 (+222)
- The Little Gym `54c520d7-86aa-423d-ac63-122ae009beb4` Seattle at Columbia City, WA: 0 → 209 (+209)
- The Little Gym `7ec2f549-5fb9-48ce-b831-546a8f4a11e4` La Grange Park, IL: 0 → 207 (+207)
- The Little Gym `1b336b2d-640e-4126-a0cf-86acf2cd347a` Somerville Assembly Square, MA: 324 → 531 (+207)
- The Little Gym `eb1942df-deca-451d-8fca-a802ba65e258` Boca/Delray, FL: 360 → 533 (+173)
- The Little Gym `49fd2e86-5d44-4d72-bd27-cc22fe0f342f` Brooklyn Heights, NY: 188 → 361 (+173)
- The Little Gym `6e45bab1-0d14-4822-b797-1f72accde2a7` Colorado Springs, CO: 446 → 616 (+170)
- The Little Gym `82282908-1505-4256-adba-98a3e61aebde` Durham, NC: 589 → 757 (+168)
- The Little Gym `ac43d362-2700-4c48-bc93-5d8974072d0f` Middleton, WI: 376 → 532 (+156)
- The Little Gym `9c43ab06-6cb9-42ef-a3b6-a019ac958cc8` Chesapeake, VA: 456 → 605 (+149)
- The Little Gym `903094c9-fbed-49e1-9639-2ace406636e2` Sarasota, FL: 248 → 396 (+148)
- The Little Gym `26aad00e-37ae-42c2-bf46-9cbe64602438` Celebration, FL: 0 → 136 (+136)

## Anomalies (0)

- none

## Kept prior (0) — failed or not pulled

- none

## Method notes

- Window is explicitly 2026-11-30..2026-12-06 (one week). week_window(0) on a Monday would have pulled next week.
- Public Unleashed calendar only: reservationCount + availableSlots. No products/prices pulled. No unique-kids field exists.
- Swim brands (Water Wings and any swim) excluded. Class 101 and Sylvan are in the API but not in the unified file, so they were not pulled into the fold.
- New API parks not already in the unified file are recorded in raw output and not added.
- 0-class (ok_no_classes) sites are folded as enrolled=null (unknown), never 0, and are stamped this week.
- Failed calendar requests keep prior values and the Sep 7–13 stamp.

