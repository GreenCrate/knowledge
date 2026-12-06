---
title: ESP32 pinout notes
type: document
summary: Condensed notes on which ESP32 pins are safe to use, which are input-only and which affect boot.
tags: [esp32, reference, pinout]
related: [esp32-devkit]
source: https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/peripherals/gpio.html
pages: 4
specs:
  Applies to: ESP32-WROOM-32 DevKit
  Format: Notes, summarised from the vendor datasheet
  Revision: 2026-11
---
These notes apply to the [[esp32-devkit]]. Always check the vendor datasheet for your exact module.

## Safe general-purpose pins {#safe}

GPIO 4, 13, 16 to 19, 21 to 23, 25 to 27, 32 and 33.

## Input-only pins {#input-only}

GPIO 34, 35, 36 and 39 have no output driver and no internal pull-ups.

## Strapping pins {#strapping}

| GPIO | Effect at boot |
| --- | --- |
| 0 | Low enters download mode |
| 2 | Must be low or floating to flash |
| 5 | Affects SDIO timing |
| 12 | High selects 1.8 V flash and can stop boot |
| 15 | Low silences boot log |

## I²C {#i2c}

Default pins are **SDA = GPIO 21** and **SCL = GPIO 22**, used in [[first-temperature-reading]]. Any free pin can be remapped in software.

## Do not use {#avoid}

GPIO 6 to 11 connect to the internal flash.
