---
title: TMP117 temperature sensor
type: module
summary: High-accuracy digital temperature sensor on a small breakout board, read over I²C.
tags: [sensor, temperature, i2c, 3.3V]
related: [esp32-devkit, resistor-10k]
specs:
  Accuracy: ±0.1 °C (−20 to 50 °C)
  Resolution: 0.0078 °C
  Interface: I²C, address 0x48 (default)
  Supply: 1.8 to 5.5 V
  Current: 3.5 µA at 1 Hz
updated: 2026-11-30
---
## Wiring

| Breakout | [[esp32-devkit]] |
| --- | --- |
| VCC | 3V3 |
| GND | GND |
| SDA | GPIO 21 |
| SCL | GPIO 22 |

Most breakouts include pull-ups. If yours does not, add a [[resistor-10k|10 kΩ resistor]] from each of SDA and SCL to 3V3.

## Reading it

The full walk-through is in [[first-temperature-reading]]. The short version: read the 16-bit register `0x00` and multiply by 0.0078125 to get °C.
