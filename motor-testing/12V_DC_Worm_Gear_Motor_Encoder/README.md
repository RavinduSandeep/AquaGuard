# 12 V DC worm gear reduction motor with encoder

Bench test for the motor bought as "DC 12 V Torque Worm Gear Motor Reduction
with Encoder", driven from the ESP32-S3 dev kit. This is a test bench only; it
is not part of the tank firmware.

## Files

| File | What it is |
|---|---|
| [`Wiring_Guide.pdf`](Wiring_Guide.pdf) | Wiring diagram, connection list, wire colours, L298N setup, how to run the test, fault finding (7 pages) |
| `Wiring_Guide.html` | Source of the PDF. Edit this, then print it to PDF again |
| [`DC_Worm_Motor_Test/`](DC_Worm_Motor_Test/) | Test sketch (`DC_Worm_Motor_Test.ino`) and its `platformio.ini` |

## The motor

A small brushed 12 V DC motor (size "370") fixed to a worm gearbox, with a
magnetic (Hall) encoder on the back of the motor. Motors sold under this
description are usually the **JGY-370** family. The exact model of this unit
has not been confirmed: check the sticker on the motor.

| Property | Typical for the JGY-370 family | This motor |
|---|---|---|
| Rated voltage | 12 V DC (6 V and 24 V versions exist) | 12 V |
| No-load speed at the output shaft | One fixed speed per version, from about 2 to 150 RPM | not yet known: read the sticker |
| Gear ratio | Set by the speed version | not yet known |
| Stall current | About 1 A to 1.6 A at 12 V, depending on the version | not measured |
| Output shaft | 6 mm, D-shaped, at a right angle to the motor | to check |
| Self-locking | Yes: the output shaft cannot be turned from outside while the motor is off | to check |
| Encoder | Two-channel Hall encoder (A and B), usually 11 pulses per motor turn | pulse count not confirmed |
| Encoder supply | 3.3 V to 5 V | use 3.3 V with the ESP32 |
| Wires | 6: motor +, motor −, encoder power, encoder GND, signal A, signal B | colours to confirm |

The "typical" column comes from seller listings for this motor family, not
from a data sheet for this unit. Fill in the last column as you measure.

What matters about a worm gear motor:

- **It holds its position with the power off.** Good for a valve: no current
  is needed to keep it where it is.
- **It is slow and strong.** It will not stop for a finger or a jammed
  mechanism; it stalls and draws its full stall current instead. The test
  sketch switches off when the encoder shows no movement.
- **Do not turn the output shaft by force.** The gearbox can be damaged.
- **The speed is fixed by the gearbox.** The sketch can slow it down (PWM),
  not speed it up beyond its rated speed.

## The encoder

Two Hall sensors read a small magnet disc on the motor's own shaft, before the
gearbox. Each gives a square wave; the two are a quarter of a step apart, so
the order in which they change tells the direction.

```
counts per output turn = pulses per motor turn × 4 × gear ratio
```

The sketch counts every edge of both signals (the "× 4"). With the usual 11
pulses and, as an example, a 1:100 gearbox, that is 4400 counts per turn, or
about 0.08° per count. Section 8 of the wiring guide shows how to measure the
real number for this motor.

## Wiring in short

The motor needs a driver between it and the ESP32. The guide uses an **L298N
module**; a TB6612FNG works with the same sketch (section 9 of the guide).

| ESP32-S3 pin | Goes to |
|---|---|
| GPIO15 | L298N ENA (speed, PWM; ENA jumper removed; 10 kΩ from ENA to GND) |
| GPIO13 | L298N IN1 |
| GPIO14 | L298N IN2 |
| GND | L298N GND, together with the 12 V supply negative |
| 3V3 | Encoder power (never 5 V) |
| GND | Encoder GND |
| GPIO16 | Encoder signal A |
| GPIO17 | Encoder signal B |

12 V supply + to the L298N 12V terminal; motor + and − to OUT1 and OUT2.

## Running the test

```bash
cd motor-testing/12V_DC_Worm_Gear_Motor_Encoder/DC_Worm_Motor_Test
pio run -t upload
pio device monitor
```

If `pio` is not on PATH, use `.work/motor-test-tools/bin/pio` from the
repository root, or install it with `pip install platformio`. Uploading
replaces the tank firmware on the board; flash `aquaguard_s3` again afterwards.

Commands (115200 baud, press Enter after each): `f 40` forward at 40 % power,
`r 40` reverse, `s` stop, `p` print the count, `z` zero the count, `n 4400`
set the counts per output turn, `m 90 40` turn by 90°, `x 0` / `x 1`
no-movement protection off / on, `?` help.

The motor is off at power-up, stops after 60 seconds of turning, and stops when
it has 30 % power or more and the encoder shows no movement for 1.5 seconds.

## What has been tested

- The sketch builds for the ESP32-S3 (PlatformIO, 1 December 2026).
- **Nothing here has been tried on real hardware yet**: not the wiring, not
  the sketch on a board, not the motor.
- The wire colours, gear ratio and encoder pulse count are the usual values
  for this kind of motor, not confirmed for this unit.
- There are no end stops. `m` moves by encoder count and then cuts the power;
  it does not correct the position afterwards. Keep the motor off the valve.
