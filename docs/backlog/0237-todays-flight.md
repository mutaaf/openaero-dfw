---
id: 0237
title: "Today's flight": one shared daily mission, the same for everyone, with no server
status: shipped
priority: P1
size: M
lens: player-feel
created: 2026-12-02
pr: 358
---

## Why
The game has 100+ missions and a personal best on each, but nothing says "start here today". A first-timer who has
landed on 35C three times has to pick from a long list to find a reason to come back. A daily pick, derived from the
Dallas calendar date alone (no server, no account, no leaderboard), gives every player the same flight on the same
day so "did you get the Addison crosswind today?" is a real conversation, and gives a returning player a
default tap. This is the replay lens, not vanity: it only chooses among missions that already exist and grade.
The date rule is the whole feature, so it must be checkable and reproducible. (Pattern: seeded daily challenges in
browser games need no backend when the seed is the date; the choice here is a pure function of the date.)

## What
- `src/daily.js` (new, pure): `dailyKey(now)` = the Dallas calendar date `YYYY-MM-DD` (America/Chicago via
  `Intl.DateTimeFormat`, the zone `src/sun.js` already uses for "Now"), `dailyPick(key, missions)` = a stable hash of
  the key (a small integer hash such as FNV-1a, in the file, no library) indexing a fixed ordered pool of mission
  keys, plus a time-of-day preset (day, dusk, night where the mission has night support) from the same hash.
  The pool is a literal list of mission keys in the file (approaches and short drills the Kid level can fly;
  not the dynamic `crosswind_today`, whose runway depends on live METARs and would differ between players).
- The start screen shows a "Today's flight" row on top of the mission picker: the mission's name, the time of day,
  and a one-tap Fly. Hidden when the pool mission is not in the catalogue (a renamed key must not throw).
- Result: `openaero_daily_v1 = { v: 1, key, grade, at }` records only the best grade for that date key, one
  record (the previous day's is replaced); tolerate storage that throws. Add it to AGENTS.md invariant 6 list.
- The row says "done today: B" once graded. No streak counters, no share card, no notification.

## Acceptance criteria
- [ ] `dailyKey` returns the Dallas date: 2026-12-02T05:59Z is 2026-12-01 and 2026-12-02T06:01Z is 2026-12-02 (06:00Z is
      midnight CST), and a DST-change day (2027-03-14) rolls over at the right instant.
- [ ] `dailyPick` is deterministic: the same key gives the same mission and preset on every call, and 60
      consecutive date keys use at least 6 different pool missions (no day repeats the previous day's pick).
- [ ] The row is visible and tappable at 390x844 touch and 1280x720 keyboard (Tab reaches it, Enter flies it).
- [ ] Flying it and landing records the grade under today's key; the next date key shows no "done" mark.
- [ ] Kid shows no ads here and nothing in flight changes; boot JS stays under the budget (the module is tiny, or
      lazy with the start screen's other chunks).

## Test plan
tests/unit/daily.test.js (the date edges above, determinism, spread, a missing pool key). e2e: start screen shows the
row, Fly starts that mission (stub the clock with Playwright `page.clock`), grade writes `openaero_daily_v1`.

## Out of scope
Leaderboards, streaks, sharing, notifications, a server-chosen mission, different weather per player.
