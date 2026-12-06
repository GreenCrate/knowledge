---
title: 10 kΩ resistor
type: component
summary: Through-hole carbon film resistor, the default value for pull-ups and voltage dividers.
tags: [passive, through-hole, pull-up]
related: [esp32-devkit]
specs:
  Resistance: 10 kΩ
  Tolerance: ±5 %
  Power rating: 0.25 W
  Package: Axial, 6.3 mm body
  Colour code: Brown, black, orange, gold
updated: 2026-12-01
---
## Reading the colour bands

Hold the resistor with the gold band on the right. The bands read **1 – 0 – ×1000**, so 10 × 1000 = 10 000 Ω. If in doubt, measure it with the [[multimeter#measuring-resistance|multimeter]].

## Common uses

- **Pull-up** on an input pin, for example a button on the [[esp32-devkit]].
- **Voltage divider** with a second 10 kΩ to halve a voltage.
- Pull-up on the I²C lines when a breakout like the [[tmp117-sensor]] has none.

> [!TIP]
> Keep a strip of 10 kΩ and 4.7 kΩ in the parts drawer. They cover most pull-up needs.
