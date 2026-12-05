---
title: Your first temperature reading
type: guide
summary: Wire a TMP117 sensor to an ESP32 and print the temperature over USB.
tags: [esp32, sensor, i2c, beginner]
related: [esp32-devkit, tmp117-sensor, esp32-pinout-notes]
specs:
  Time: 30 min
  Difficulty: Beginner
  Parts: ESP32 DevKit, TMP117 breakout, 4 jumper wires
---
## Parts

- [[esp32-devkit]]
- [[tmp117-sensor]] breakout (solder its header first, see [[soldering-basics]])
- Four jumper wires and a breadboard

## 1. Wire it {#wire}

Follow the wiring table on the [[tmp117-sensor#wiring|sensor page]]. SDA goes to GPIO 21 and SCL to GPIO 22, which are the default I²C pins listed in [[esp32-pinout-notes#i2c]].

## 2. Upload the code {#code}

```cpp
#include <Wire.h>

void setup() {
  Serial.begin(115200);
  Wire.begin(21, 22);
}

void loop() {
  Wire.beginTransmission(0x48);
  Wire.write(0x00);
  Wire.endTransmission(false);
  Wire.requestFrom(0x48, 2);
  int16_t raw = (Wire.read() << 8) | Wire.read();
  Serial.printf("%.2f °C\n", raw * 0.0078125);
  delay(1000);
}
```

## 3. Read the output {#output}

Open the serial monitor at 115200 baud. You should see about room temperature, once per second.

> [!NOTE]
> Reading −0.01 °C or nothing? Check the address with an I²C scanner and confirm 3.3 V on VCC with a [[multimeter]].
