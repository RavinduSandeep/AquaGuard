# Changelog

Each program has its own version number (see `versions.json`). Versions follow
`MAJOR.MINOR.PATCH`: PATCH for fixes, MINOR for new features, MAJOR for
changes that break compatibility. The data schema number goes up whenever the
shape of the data shared by the unit, Firebase and the app changes.

## 2026-12-10 (metal-gear drive requirement)

### Mechanical design requirements

- Recorded the owner's selection of two directly meshing metal gears and the
  user-measured 5.81 mm DM996 output spline OD in the V2 dimension metadata.
- Added `METAL_DRIVE_REQUIREMENTS.md` with the existing 20T/36T module-2
  targets, a matching splined metal horn interface, bearing-support and
  manual-release requirements, and Sri Lankan sourcing/quotation leads.
- Tooth count, spline height, horn fit and metal shaft/journal interfaces
  remain unconfirmed. Existing STLs and validation reports are explicitly
  earlier prototype references, not a tested metal conversion.
- Geometry, firmware, phone app and data schema versions are unchanged by
  this documentation and measurement update.

## 2026-12-10 (system picture on phones)

### Phone app 0.10.1

- The "How it is connected" picture is always shown on phones and sits right
  under the controls. Before, it was folded behind a Show link at the bottom
  of the Dashboard and easy to miss.
- The red "This phone has no connection" strip no longer flashes while the
  app starts: the link counts as lost only after it has connected once or
  five seconds have passed.

Tested: type check and 42 tests; in a desktop browser at 320, 390 and 430 px
with the real bench unit, which was offline. Not tested: the moving water at
phone width (it needs a unit that is reporting with the valve commanded
open), a real phone, Expo Go.

## 2026-12-10 (system status and activity details)

### Phone app 0.10.0

- **Status line.** The "Live / Offline" dot in the header is now a tappable
  pill with a moving line: a heartbeat while the unit reports, an amber
  heartbeat when something needs attention, a slow wave while the unit sleeps
  to save power, a red flat line when the unit is silent or this phone has no
  connection, and a red jagged line when the unit reports a fault. The word
  beside it always states the status; the line holds still under the
  reduced-motion setting.
- **Red alarm strip.** When the status is red, a strip appears under the
  header on every screen with what is wrong and, for a silent unit, a count of
  how long there has been no signal. The tank card gets a red outline, the
  Activity tab's mark turns red, and fault notices use the same red in light
  and dark. Being asleep to save power is expected and is not red.
- **System status sheet.** Tapping the pill or the strip lists every check:
  this phone's connection, the unit's reports, Wi-Fi, level sensor, float
  loop, emergency stop, relay K1, valve command, safety, faults and warnings.
  While the unit is silent, everything only the unit knows reads "Unknown
  while silent" instead of the last values.
- **Activity timeline.** One list, grouped by day, of the unit's events and
  the requests sent from this phone, with a count for today and a "My
  actions" filter. Each row opens its details: a sentence on what the event
  means, the exact time, the unit's running time, the raw event code; for a
  request, the unit's answer, the reason for a refusal and how long the
  answer took.
- **Record of requests.** Every request (valve on or off, mode, acknowledge,
  mute, settings) and the unit's answer is noted on the phone, up to 100 per
  unit. The settings PIN is never stored. What is sent to the unit is
  unchanged.
- **Demo.** The status sheet has a demo-only switch for Normal, Offline and
  Fault, so those looks can be seen without a real problem.
- 5 new logic tests (42 in all).

Not changed: firmware 0.7.0, data schema 4, the database rules.

Tested: type check and tests; in a desktop browser (dark mode) at 360, 390
and 1100 px with the demo's offline and fault switch; the offline strip also
with the real bench unit, which was silent at the time. Not tested: a real
fault, the asleep and no-connection states, light mode for the new parts, a
real phone, Expo Go, a screen reader, and sending a request to a real unit
from this version.

## 2026-12-09 (clamp-on DM996 actuator with manual release)

### Mechanical design prototype 0.2.0

- New `designs/DM996_Clamp_On_Manual_Override_V2/` follows the user's reference
  photo with a protected motor case, pipe-mounted bracket and retained factory
  valve lever. The first design remains available as an earlier prototype.
- A freely rotating external arm is locked to the motor-side clutch core by a
  retained 5 mm steel pull pin. Removing it permits manual opening or closing
  with the housing fitted; two pointers show the alignment for reconnection.
- Adjustable V saddle for 16–32 mm pipe OD, twin steel bands, 46 mm height
  travel, +/-8 mm foot alignment and 36–68 mm follower reach. Padded grip
  screws accommodate the stated 8–22 mm lever-width starting envelope.
- Separate printable actuator parts, six fit tests, regenerated individual
  controller/power/sensor cases, two assembled references, an interactive
  AUTO/MANUAL viewer, editable CAD, hardware list and installation guide.
- Single-solid mesh checks, both gear pairs and sampled AUTO/MANUAL motion
  checks are recorded. No physical print, actual fitting, load, life or
  weather-protection test has been completed. Manual release is not automatic
  fail-closed protection; no production firmware or interlock wiring changed.
- Firmware, phone app and data schema versions are unchanged by this design work.

## 2026-12-09 (DM996 actuator and component cases)

### Mechanical design prototype 0.1.0

- New `designs/DM996_Half_Inch_Valve_Actuator/` package: separate printable
  solids, five fit coupons, an assembled reference, an interactive 3D viewer,
  editable constructive CAD and dimension settings.
- Module-2 20T/36T gears provide an ideal 1.8:1 ratio (162 degrees of servo
  movement for 90 degrees at the valve), with a 28T/28T alternative. Three
  6001 bearings support the journals; a steel hex shaft, replaceable stem
  socket, padded V clamp and M5 rods provide a serviceable adjustable frame.
- Separate controller, low-voltage power/relay and roof-sensor cases, each
  with its own lid and slotted board tray. Optional gaskets and panel lid
  are explicitly unverified; no ingress rating is claimed.
- Internet references, component assumptions, a measurement sheet, print
  guidance and hardware quantities are documented. The user confirmed DM996;
  exact valve, mounting pattern and board variants still require measurement.
- Geometry and slicer checks are included. No physical printing, fit, torque,
  lifetime or enclosure test has been performed. The guide explains that a
  servo ball valve does not preserve the original normally closed valve's
  power-off behavior. Production firmware and interlocks were not changed.
- No firmware, app or schema version changes for these mechanical assets.

## 2026-12-09 (app redesign)

### Phone app 0.9.0

- New design system in `src/ui.tsx`: colour, type, spacing, radius, shadow
  and motion values in one place, light and dark, with shared buttons,
  fields, switches, segmented controls, notices, chips, sheets, toasts,
  skeletons and empty states.
- New navigation: **Dashboard, Analytics, Automation, Activity, Settings**.
  A bottom bar on phones (with the safe area respected); a sidebar that
  folds to icons from 920 px wide, with two-column pages.
- Dashboard: an animated tank (`src/Tank.tsx`) whose water height follows
  the reported level, with start, stop and low marks and a level band
  (very low, low, normal, full, unknown). The surface only moves while the
  reading is live; a stale reading is drawn grey and labelled. Valve on /
  off, the automatic-filling switch, alerts with Acknowledge and Mute, the
  filling plan and system health are on the same screen.
- Analytics (was History): day, week and month ranges, plus estimates from
  the level samples: water used, average a day, use per day, refill list,
  busiest hour and time until the start level. Water used during a refill
  cannot be seen without a flow sensor and is left out; this is stated on
  the screen.
- Automation (was Control): mode, a picture of the fill rule, filling
  times, manual open and close, alarms, and the limits that always apply.
- Activity: current faults and warnings, the event log with filters and
  severity marks, and the maintenance logbook.
- Settings: device and connection details with Wi-Fi strength, help when
  the unit is not reporting, diagnostics, unit settings (technical groups
  under "advanced"), versions and safety notes.
- Confirmations, the settings PIN and the unit list are bottom sheets on a
  phone and dialogs on a wide screen. The unit's answer to a request is
  shown as a message; a second request cannot be sent while one is waiting.
- Motion (page fade, water level, live dot, flow drops) stops when the
  system's reduced-motion setting is on.
- New tested helpers in `src/logic.ts`: `levelState`, `wifiQuality`,
  `eventTone`, `formatAgo`, `fillsFrom`, `usageByDay`, `drainRate`,
  `peakHour`. 37 tests pass.
- Unchanged: every request to the unit, the Firebase data layout, sign-in,
  the demo, and the rule that the app only ever shows what the unit reports.
- Not done: installable web app (manifest, offline cache), and the unit's
  own local page.
- Checked in a desktop browser with the demo unit at 320, 390, 430, 768,
  860 and 1024 px and a full window, light and dark. Not run against a real
  unit, on a phone, or in Expo Go.

### Firmware

- No change (0.7.0). Data schema stays 4.

## 2026-12-03 (DM996 servo test bench)

No version changes: the tank firmware and the phone app are untouched.

### Motor testing

- New folder `motor-testing/DM996_Servo/`.
- `DM996_Servo_Test/`: sketch. Servo signal on GPIO13, 50 Hz pulses. Commands
  for angle, raw pulse width (limited to 400 to 2600 µs), speed in degrees
  per second, calibration, sweep and off. No pulses until the first command.
- `tester/` and `Start_Servo_Tester.command`: page at `http://localhost:8766`
  with a dial that draws the commanded angle, a slider, a back-and-forth test
  and a step-by-step way to find the servo's real end points and range.
- `README.md`: wiring (separate 5 to 6 V supply, common ground) and the usual
  figures for this class of servo; no DM996 data sheet was found.
- The sketch builds; the page was tried against a simulated board.
- New simple view (`tester/simple.html`, now the first page; the full page
  moved to `/full`): dial, slider, five angle buttons, sweep, OFF, and a
  warning when the board restarts.
- On the real board: the sketch answers the page. Powered from the ESP32, the
  servo made the board restart (brownout) on each move after the first; it
  needs its own 5 to 6 V supply. Horn angles not yet confirmed.

## 2026-12-01 (12 V worm gear motor test bench)

No version changes: the tank firmware and the phone app are untouched.

### Motor testing

- New folder `motor-testing/12V_DC_Worm_Gear_Motor_Encoder/` for the 12 V DC
  worm gear reduction motor with encoder.
- `Wiring_Guide.pdf` / `.html`: wiring diagram for the ESP32-S3 dev kit, an
  L298N driver module, the 12 V supply and the motor's six wires; connection
  list, usual wire colours and how to confirm them, L298N jumpers, test
  commands, how to measure the counts per turn, fault finding, and the pin
  mapping for a TB6612FNG.
- `README.md`: what the motor is, typical figures for the JGY-370 family
  (from seller listings, not confirmed for this unit) and how the encoder
  count relates to the output shaft.
- `DC_Worm_Motor_Test/`: test sketch. PWM speed on GPIO15, direction on
  GPIO13/14, encoder on GPIO16/17. Commands for forward, reverse, stop, move
  by angle, zero and status. The motor is off at power-up, stops after 60 s,
  and stops when the encoder shows no movement under power.
- Builds for the ESP32-S3. Not yet tried on hardware.

## 2026-11-27 (stepper driver wiring guide and test page)

No version changes: the tank firmware and the phone app are untouched.

### Firmware examples

- `TMC2209_Motor_Test`: new test page for the computer (`tester/index.html`,
  served by `tester/server.py`, started with `Start_Motor_Tester.command`).
  Speed in RPM, ramp, move by angle, go to an angle, continuous turning with
  live speed change, back-and-forth test, STOP.
- Sketch: `@move`, `@run`, `@stop`, `@keep`, `@zero`, `@status`, `@watch`
  line commands with speed ramps, a position count, a 20000 pulses/s limit, a
  time limit on continuous turning and a 2 minute idle switch-off. The single
  keys work as before. Checked by a simulated run (66 checks) and by real
  moves on the board through the page server. Speeds above 120 RPM not tried.
- New `Wiring_Guide_A4988.pdf` / `.html`: the same guide for an A4988 driver
  module (RESET joined to SLEEP, MS1 and MS2 to 3V3 for 1/8 step, required
  100 µF capacitor, current-limit table). From the data sheet; not yet tried
  on hardware. The test page now also offers full, 1/2 and 1/4 step.
- Sketch: after each move the board now reports how late its step pulses
  were (`@timing`, shown in the test page's messages). Measured on the real
  board: at most 15 µs late at 7.5 to 60 RPM; at 120 RPM one pulse per turn
  was up to 0.3 ms late.
- Test page: Reset button (stop, driver off, position zero, default speed,
  ramp and angles; the motor setup is kept). Checked by clicking through the
  page in a hidden browser against the real board.
- A4988 wiring tried by the owner: the motor turns, but with vibration and
  apparent lost steps. Pulse timing was measured and is not the cause;
  current limit and step-size wiring still to be checked.

- `TMC2209_Motor_Test`: new `h` command, a hold test that switches the driver
  on for 20 seconds without stepping and then off again by itself.
- New `Wiring_Guide.pdf` / `Wiring_Guide.html` in the sketch folder: wiring
  diagram for the ESP32-S3, FYSETC Silent2209 V3.0 and 12 V supply, a
  connection list and a fault-finding table.
- Checked by a simulated run (32 checks) and on the real ESP32-S3: `f`, `r`,
  `h`, `s` and `?` all answer correctly. The motor stayed limp on the first
  try; after rewiring to the guide the owner confirmed that the unloaded
  motor turns in both directions (without the optional STEP pull-down). Not
  yet tried on the valve.

## 2026-11-26 (stepper driver bench-test sketch)

No version changes: the tank firmware and the phone app are untouched.

### Firmware examples

- New standalone sketch `firmware/examples/TMC2209_Motor_Test`: STEP/DIR jog
  test for a TMC2209 driver on GPIO13/14/15, driver disabled unless a jog is
  running.
- Fix: messages and commands now work on both USB sockets of the dev kit.
  Before, they only used the native USB socket, so a board plugged in through
  the UART/COM socket showed nothing.
- Checked by building, by a simulated run on the computer (pulse count,
  timing, driver off at power-up and after each jog, stop, clock rollover),
  and on a real ESP32-S3 dev kit for start-up, `?` and `s`. Not yet tried
  with a real driver and motor.

## 2026-11-19 (diagram and valve buttons)

### Firmware 0.7.0

- `valveOn` / `valveOff` requests (also `POST /api/valve/on`, `/off`): work
  in every mode and leave the mode alone. On is the time-limited manual
  fill with every check a manual open has. Off in Auto pauses automatic
  filling for `retryMinutes` or until the next filling time starts.
- `fillAtWindowStart` (off by default): open the valve once as each filling
  time starts, unless the level is within 5 % of the stop threshold.
- Status: `valve.manualMinutes`, `valve.pauseRemainingS`, warning
  `AUTO_FILL_PAUSED`.
- 11 new logic tests (71 in total). Both builds compile; the bench-test
  build was flashed to the bare board and reports as 0.7.0.

### Phone app 0.8.0

- Tank tab: a live diagram of the installation with tappable parts, and
  Valve on / Valve off buttons.
- Filling times: start time typed like an alarm clock (hour, minute,
  AM/PM); one valve-on time for every day, so only the start is entered;
  switch for opening the valve when each filling time starts.
- 3 new tests (29 in total). Checked in demo mode in a browser.

### Data schema 4

- `config.fillAtWindowStart`; `status.valve.manualMinutes` and
  `pauseRemainingS`; command types `valveOn`, `valveOff`.

## 2026-11-19

### Firmware 0.6.0

- A filling time for each day of the week (`sunStartMin` ... `satEndMin`),
  and `scheduleDays` to switch a day off. Replaces the weekday and weekend
  windows; settings saved by 0.5 are converted when read.
- Low-level fill (`lowLevelFillPercent`, default 15, 0 = off): with the
  schedule on, a level at or below it starts a fill at any time and runs it
  to the stop threshold. If no water comes, the valve closes without a
  fault and the unit tries again after `retryMinutes`. A fill inside a
  filling time keeps the normal no-progress fault.
- Status reports `schedule.lowLevelFill` and the warning `LOW_LEVEL_FILL`.
- 6 new logic tests (60 in total). Both builds compile; the bench-test
  build was flashed to the bare board and reports as 0.6.0.

### Phone app 0.7.0

- Filling times: a week view, one row and bar per day; tap a day to set its
  times or switch it off; copy a day to every day, Monday to Friday, or the
  weekend.
- Low-level fill switch and level (steps of 5 %).
- Tank tab: a third mark on the tank for the low level, today's filling
  time by day name, a summary of days that share a time.
- Demo: fixed a wrong "Last fill took" value.
- 2 new tests (26 in total). Checked in demo mode in a browser, and against
  the bench unit for viewing.

### Data schema 3

- `config`: per-day `…StartMin` / `…EndMin`, `scheduleDays`,
  `lowLevelFillPercent`. The four weekday and weekend keys are gone.
- `status.schedule.lowLevelFill`.

### Project

- Database rules published to the live Firebase project.
- USB setup was used again on the bench board after it lost its saved
  settings on a reflash (cause not found).

## 2026-11-16 (unit list)

### Phone app 0.6.0

- Saved units: the app keeps a list of the units connected on this phone
  (up to 12). Tapping the tank name in the header opens it: switch, add
  another unit, or remove one (two taps). The About tab has the same list.
- A phone updated from an earlier version keeps its unit.
- The saved name follows the name the unit reports. Switching units forgets
  the remembered settings PIN, since each unit has its own.
- 3 new tests (24 in total). Checked in a browser: add, switch and remove,
  with one real unit and one ID that has no unit behind it.

### Project

- Users and sharing guide updated for the unit list.

## 2026-11-16 (filling times)

### Firmware 0.5.0

- Supply schedule (off by default): weekday and weekend filling windows in
  local time. Automatic fills start only inside the window; a fill running
  when it ends is stopped without a fault; manual open is unaffected; with
  no clock time the schedule is not applied and a warning is shown.
- Settings PIN (default 4211, 4 to 8 digits, changed on the local dashboard):
  required for a settings change from the phone app. Five wrong PINs block
  attempts for 5 minutes.
- The clock is now set from NTP whenever Wi-Fi has internet, not only when
  Firebase is enabled.
- Status reports the schedule state and two new warnings.
- 13 new logic tests (54 in total). Both builds compile; the bench-test
  build was flashed to the bare board and reports as 0.5.0.

### Phone app 0.5.0

- Control tab: Filling times card with a day bar and time steppers for
  weekdays and weekends.
- Settings and filling times ask for the settings PIN before saving.
- Tank tab: start and stop marks on the tank, status chips, filling-times
  summary. Tab bar icons.
- A refused request from an account without permission now says so.
- 7 new tests (21 in total). Checked in demo mode in a browser.

### Data schema 2

- `config`: `scheduleEnabled`, `weekdayStartMin`, `weekdayEndMin`,
  `weekendStartMin`, `weekendEndMin`, `utcOffsetMinutes`.
- `status.schedule`: `{ clockKnown, open, waiting }`.
- `setConfig` commands carry `pin`.

### Project

- Database rules: the command queue is readable by the unit only; any member
  may request a settings change with a PIN; other commands stay owner-only.
  Not yet published to the live project; the rules test is still not run.
- `documents/AquaGuard_Components_and_Wiring.pdf`: two-page parts list and
  wiring diagram.
- Users and sharing guide updated for the viewer role and the PIN.

## 2026-11-16

### Project

- `documents/AquaGuard_Users_and_Sharing_Guide.pdf`: how to add people and
  more units, roles, removing access, limits, and what is not built yet.
- USB setup (`provision`) was used on the bench board: it saved the settings,
  and the board signed in to Firebase and reported online.

## 2026-11-13 (USB setup)

### Firmware 0.4.0

- USB serial console: `status`, and `provision {json}` to save Wi-Fi,
  dashboard password and Firebase settings and restart. Passwords are never
  printed back. The bench-test build also has `bench-arm`.
- Wi-Fi and Firebase link changes are logged over USB.
- `scripts/provision.py` sends a git-ignored `firmware/provision.local.json`.
- `status` was checked on a bare board.

## 2026-11-13 (bench test)

### Firmware 0.3.0

- New build `aquaguard_s3_sim` for a bare board: a simulated tank and healthy
  inputs feed the real parser, validation and control logic; the valve output
  is never driven; status carries `simulated: true`. The normal build is
  unchanged in behaviour.
- The bench-test build was flashed to a bare ESP32-S3 and starts.

### Phone app 0.4.0

- Shows a warning on the Tank tab when the unit runs bench-test firmware.

## 2026-11-13 (power saving)

### Firmware 0.2.0

- Optional power saving (off by default, switched on only at the unit): deep
  sleep for 1 to 60 minutes between checks while armed, idle, healthy and at
  least 5 % above the start threshold. Wakes on the timer or the ACK button;
  stays awake while the dashboard is in use so firmware can be updated.
- The valve request, buzzer and pixel lines are held at their off levels
  during sleep.
- A wake from such a sleep re-arms only if the unit went to sleep armed and
  everything is healthy; it never clears a latched fault. Any other restart
  still boots disarmed. Three new logic tests (41 in total).
- Status reports the sleep period and the next wake time.
- Startup log moved to the native USB port.
- Flashed to a bare ESP32-S3 DevKitC-1 N16R8: it boots, detects 16 MB flash
  and 8 MB PSRAM, and starts its setup access point. Nothing that needs the
  sensor, valve, interlock, display or a sleep cycle has been exercised.

### Phone app 0.3.0

- A unit in power saving is shown as asleep with the time to its next report,
  and as offline if it misses that. The level is still labelled as the last
  report. 14 tests.

### Project

- Firebase project created and configured (rules, e-mail sign-in, web app).

## 2026-11-13 (later)

### Phone app 0.2.0

- Demo mode: "Open the demo with sample data" on the sign-in and setup
  screens. A simulated tank (seven days of history, live level, working
  controls, settings and logbook) runs entirely inside the app, so it can be
  viewed in a browser with no phone, Firebase project or unit.
- The simulation is simplified and runs faster than real life. It is not the
  firmware's control logic.

## 2026-11-13

### Firmware 0.1.0

First implementation, following the project guide.

- Control core with a single authority for the valve request (SafetyManager):
  35 % / 90 % hysteresis, disarmed at every boot, latched faults for emergency
  stop, float loop, K1 feedback, sensor, fill timeout and no progress.
- JSN-SR04T V3 automatic UART parser with resynchronisation, 7-sample median,
  range and rate validation, 2 s stale timeout, calibration capture from 21
  settled readings.
- 20 ms control task with a 3 s watchdog; valve request held LOW from the first
  line of `setup()`.
- OLED, eight-pixel WS2812 bar, buzzer patterns, ACK button.
- Local dashboard and REST/SSE API with password sign-in, settings,
  calibration, diagnostics, event log and authenticated firmware upload.
- Protected setup access point for first-time configuration.
- Optional Firebase sync: status, 5-minute history, events, and remote
  requests that pass through the same safety checks.
- Settings stored in NVS with a CRC; emergency-stop, float and fill-timeout
  latches survive a power cycle.
- 38 native unit tests. Builds for ESP32-S3 (1.5 MB of the 6.5 MB app slot).
- Not yet tested on hardware.

### Phone app 0.1.0

First implementation (Expo / React Native, Android + iOS + web).

- Sign-in, device pairing by Device ID.
- Tank, History (level chart with fill periods, table view, events), Control,
  Settings (data entry), Logbook (maintenance entries and installation
  record), About (versions).
- 13 unit tests for the app logic.
- Not yet run against a live Firebase project.

### Data schema 1

- First definition of `/devices/<deviceId>/…` in Firebase and of the status
  JSON shared by the local API, Firebase and the app.

### Project

- Firebase database rules and an emulator test for them (test not yet run).
- `versions.json` and `scripts/sync-versions.mjs` as the single source of
  version numbers.
- Documentation: root README, firmware and app READMEs, remote access guide.

### Earlier the same day

- Project guide and initial README added.
