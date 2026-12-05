---
title: Digital multimeter
type: tool
summary: Measures voltage, current, resistance and continuity; the first tool to reach for when something does not work.
tags: [measurement, bench, debugging]
related: [resistor-10k]
specs:
  DC voltage: up to 600 V
  Resistance: up to 40 MΩ
  Continuity: Beeper below about 50 Ω
  Category: CAT III 600 V
---
## Measuring resistance

1. Set the dial to **Ω**.
2. Make sure the part is **not powered**.
3. Touch the probes to each leg. A [[resistor-10k]] should read between 9.5 and 10.5 kΩ.

## Checking a solder joint

Use continuity mode across the joint. A beep means a good connection. This is the last step of [[soldering-basics]].

## Measuring voltage

Set to **V⎓**, black probe on ground, red probe on the point to measure. On the [[esp32-devkit]] the `3V3` pin should read 3.2 to 3.4 V.
