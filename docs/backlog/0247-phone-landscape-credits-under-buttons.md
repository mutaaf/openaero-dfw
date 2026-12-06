---
id: 0247
title: Phone landscape: the imagery credit line prints under the gear/flaps/brakes buttons
status: ready
priority: P2
size: S
lens: accessibility
created: 2026-12-03
pr:
---

## Why
Validator device check, 844x390 (iPhone landscape, touch, 4x CPU throttle), 4 NM final, 10 s after Fly:
the faint "Imagery © Esri, Maxar, Earthstar Geographics…" credit sits behind the GEAR DN / FLAPS /
BRAKES / ILS AUTO row, so the two overprint and the credit is unreadable. (390x844 portrait is clean:
the credit has its own line under the controls.) Screenshot: validator scratchpad `shots/iphoneL-flight.png`.

## What
In landscape phone sizes, move the credit line clear of the control row (above the HUD bottom edge, or
into the Credits screen only, keeping the required attribution reachable).

## Acceptance criteria
- [ ] At 844x390 the credit line's box does not intersect any control button's box
- [ ] Attribution text remains visible or one tap away (Credits link)
- [ ] 390x844 and 1280x720 unchanged

## Test plan
A device-layout spec asserting the bounding boxes do not intersect at 844x390.

## Out of scope
Other overlays; frame time (SwiftShader fps in this sandbox is not a phone's, see docs/PERF.md).
