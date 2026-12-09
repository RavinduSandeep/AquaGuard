# DM996 servo

Bench test for a DM996 servo on the ESP32-S3 dev kit, with a page on this
computer that draws the servo angle. This is a test bench only; it is not part
of the tank firmware.

## Files

| File | What it is |
|---|---|
| `Start_Servo_Tester.command` | Double-click to open the test page at `http://localhost:8766` |
| `tester/` | The simple page (`simple.html`), the full page (`index.html`) and the small program that links it to the board (`server.py`) |
| [`DM996_Servo_Test/`](DM996_Servo_Test/) | The sketch for the board and its `platformio.ini` |

## The servo

No data sheet for the DM996 was found, and the details you meant to send did
not arrive, so the figures below are the usual ones for a standard-size 15 kg
digital metal-gear servo (the MG996R class). Check them against your seller's
listing and fill in the last column.

| Property | Usual for this class | This servo |
|---|---|---|
| Supply voltage | 4.8 V to 6 V (some are rated to 7.2 V) | to check |
| Stall current | About 2 A to 2.5 A at 6 V | not measured |
| Torque | About 13 to 15 kg·cm | to check |
| Control signal | One pulse every 20 ms (50 Hz); pulse width 500 µs to 2500 µs | to find with the test page |
| Turning range | 180°. The same body is also sold as 90°, 270° and as a 360° continuous version | to find with the test page |
| Wires | Brown or black = ground, red = power, orange / yellow / white = signal | to check |

A servo has **no feedback wire**. The board tells it where to go and cannot
read where it is. The angle on the page is the commanded angle. It matches the
real horn only after you have found the real range ("Find the real angle").

If the horn keeps turning round and round instead of going to a position, you
have the 360° continuous version: the pulse width then sets speed and
direction, and it has no angle to find.

## Wiring

| Servo wire | Goes to |
|---|---|
| Signal (orange / yellow / white) | ESP32 **GPIO13** |
| Power (red) | **+** of a separate 5 V to 6 V supply, 2 A or more |
| Ground (brown / black) | **−** of that supply **and** an ESP32 **GND** pin |

- **Do not power the servo from the ESP32's 3V3 or 5V pin.** It can draw more
  than 2 A when it starts or stalls; the board restarts or its regulator is
  damaged. A 5 V 2 A (or larger) supply or a 4-cell AA / 6 V battery pack works.
- The grounds must be joined: supply negative, servo ground and ESP32 GND.
  Without that the servo twitches or ignores the signal.
- Never more than the servo's rated voltage on the red wire. 12 V destroys it.
- The 3.3 V signal from the ESP32 is normally enough for these servos.
- Fit the horn only loosely for the first test and keep fingers clear.

## Running the test

1. Upload the sketch (this replaces whatever is on the board):

   ```bash
   cd motor-testing/DM996_Servo/DM996_Servo_Test
   pio run -t upload
   ```

   If `pio` is not on PATH, use `.work/motor-test-tools/bin/pio` from the
   repository root, or install it with `pip install platformio`.
2. Switch on the servo's supply.
3. Double-click `Start_Servo_Tester.command`. The page opens in the browser.
   It needs Python with `pyserial`. Close any serial monitor first: only one
   program can use the USB port.

The page opens on a **simple view**: the dial, the angle in large figures, a
slider, five angle buttons, a sweep button and OFF. It shows a warning if the
board restarts, which means the servo is pulling the supply down. The link at
the bottom opens the full page (`/full`), which has:

- **Servo angle:** a dial with the horn drawn at the commanded angle, the
  angle in large figures, and the pulse width being sent.
- **Move to an angle:** a slider, a box and quick buttons. The speed is in
  degrees per second.
- **Back-and-forth test:** sweeps between two angles until stopped.
- **Find the real angle:** step the pulse width in small amounts to find each
  end of travel, mark both ends, measure the angle between them with a
  protractor and save it. After that the dial and the angles are right for
  this servo. The values are kept in the browser, not on the board.
- **OFF:** stops the pulses. An analogue servo then goes limp; many digital
  servos keep holding their last position until the power is removed.

No pulses are sent until the first command, so the servo does not jump when the
board starts. The first move is at the servo's own full speed.

Without the page, the same commands work in a serial monitor at 115200 baud:
`a 90` go to 90°, `u 1500` raw pulse width, `v 60` speed, `c 500 2500 180`
calibration, `w 0 180 500` sweep, `s` stop the sweep, `o` off, `p` print the
position, `?` help.

## What has been tested

- The sketch builds for the ESP32-S3 (3 December 2026).
- The page and its server were tried against a simulated board on this
  computer: commands arrive, the dial follows, a 270° range redraws the dial.
- On the real ESP32-S3 (3 December 2026): the sketch runs and answers the
  page. With the servo powered from the ESP32 itself, the board restarted
  ("Brownout detector was triggered") on each move after the first, so the
  servo needs its own supply. Nobody has confirmed yet that the horn moves to
  the right angles.
- The pulse timing has not been measured, and the 500 to 2500 µs / 180°
  starting values are not confirmed for this servo.
