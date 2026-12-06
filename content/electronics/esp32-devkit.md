---
title: ESP32 DevKit
type: module
summary: Dual-core Wi-Fi and Bluetooth microcontroller board with USB, 3.3 V logic and about 30 usable pins.
tags: [microcontroller, wifi, bluetooth, 3.3V]
related: [esp32-pinout-notes, tmp117-sensor]
specs:
  Core: Dual-core Xtensa LX6, 240 MHz
  Flash: 4 MB
  SRAM: 520 KB
  Logic level: 3.3 V
  Wireless: Wi-Fi 802.11 b/g/n, Bluetooth 4.2 + BLE
  USB: USB-C, CP2102 bridge
source: https://www.espressif.com/en/products/socs/esp32
updated: 2026-11-28
---
## Overview

The board most guides here start from. It runs from USB, and the pins are **3.3 V only**: do not connect 5 V signals directly.

Pin details, strapping pins and the ones to avoid live in [[esp32-pinout-notes]].

## Power

| Pin | Use |
| --- | --- |
| `5V` / `VIN` | Input from USB or an external 5 V supply |
| `3V3` | Regulated 3.3 V out, about 500 mA shared |
| `GND` | Ground (several pins) |

## Used in

- [[first-temperature-reading]]: reads the [[tmp117-sensor]] over I²C.

> [!WARNING]
> GPIO 6 to 11 are wired to the flash chip. Using them crashes the board.
