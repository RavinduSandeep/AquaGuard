# AquaGuard

Smart residential water tank monitoring and automatic filling, built on an ESP32-S3.

A waterproof ultrasonic sensor on the roof measures the tank level. The
controller opens a normally closed inlet valve at 35 % and closes it at 90 %.
A float switch and an emergency stop cut valve power through a relay on their
own, without any software. You watch and manage the tank from a phone app,
from anywhere.

## Current versions

| Program | Version | Where it lives | Status |
|---|---|---|---|
| Firmware (ESP32-S3) | **0.7.0** | [`firmware/`](firmware/) | Bench-test build runs on a bare ESP32-S3 N16R8 and reports to Firebase; 71 logic tests pass; not yet run with the sensor, valve or interlock wired |
| Phone app (Android, iOS, web) | **0.10.1** | [`mobile/`](mobile/) | Redesigned interface with a system status line and a detailed activity timeline. Type-checks; 42 tests pass; checked in a browser in demo mode. The red offline look was also seen once with the real bench unit, which was silent. Not yet run on a real phone or in Expo Go, and no request has been sent to a real unit from this version |
| Data schema (unit ↔ cloud ↔ app) | **4** | [`docs/firebase-setup.md`](docs/firebase-setup.md) | Top-up setting, valve on / off requests |
| Project guide | 13 Nov 2026 | [`documents/`](documents/) | Hardware design, 21 pages |
| Components and wiring sheet | 16 Nov 2026 | [PDF](documents/AquaGuard_Components_and_Wiring.pdf) | Parts list and wiring diagram, 2 pages, taken from the project guide |
| Users and sharing guide | 16 Nov 2026 | [PDF](documents/AquaGuard_Users_and_Sharing_Guide.pdf) | Adding people and more units, 4 pages; the cases in it are not yet tried |
| DM996 valve actuator and cases | **0.2.0 prototype** | [Clamp-on actuator and manual-release guide](designs/DM996_Clamp_On_Manual_Override_V2/START_HERE.html) | Metal meshing-gear requirement and user-measured 5.81 mm servo spline recorded; metal interfaces pending; existing meshes remain prototype references; physical fit, torque and ingress protection unverified |

Version numbers are kept in one file, [`versions.json`](versions.json), and
copied into each program by `node scripts/sync-versions.mjs`. Every change is
listed in [`CHANGELOG.md`](CHANGELOG.md).

## What is in this repository

```
documents/   Project guide (.docx), 2-page components and wiring sheet, users and sharing guide (PDF)
firmware/    ESP32-S3 firmware (PlatformIO, Arduino C++) and the local web dashboard
             firmware/examples/ holds a separate stepper driver bench-test sketch
motor-testing/  Motor bench tests, one folder per motor (wiring guide PDF and test sketch)
mobile/      Phone app (Expo / React Native, TypeScript)
firebase/    Database access rules and their test
docs/        Remote access setup guide
scripts/     Version sync
```

## How the parts connect

```
Roof: JSN-SR04T sensor ──RS485──▶ ESP32-S3 controller ──▶ valve (through relay K1)
                                      │   ▲
            float + emergency stop ───┘   │  hardware interlock, no software involved
                                      │
              home Wi-Fi ─────────────┤
                                      ├──▶ local dashboard  http://<unit-ip>/   (works with no internet)
                                      └──▶ Firebase (outbound HTTPS only) ◀──▶ phone app, anywhere
```

### Remote access at no cost

The recommended and implemented method is **Firebase Realtime Database on the
free Spark plan** (no payment card):

- The unit only makes outbound connections, so there is no port forwarding and
  the controller is never exposed to the internet.
- The app gets live updates, sign-in and per-unit access rules.
- One codebase runs on Android, iOS and the web. It runs in the free Expo Go
  app, so no paid developer account is needed to use it.
- If the internet is down, the unit keeps working and the local dashboard still loads.

Alternatives considered and the reasons are in
[`docs/firebase-setup.md`](docs/firebase-setup.md#why-firebase).

## Getting started

1. **Buy and wire** the hardware using the
   [project guide](documents/AquaGuard_ESP32_S3_Complete_Project_and_Sri_Lanka_Buying_Guide.docx).
2. **Flash the firmware**: [`firmware/README.md`](firmware/README.md).

   ```bash
   cd firmware
   pio test -e native                  # logic tests, no board needed
   pio run -e aquaguard_s3 -t upload   # build and flash
   ```

3. **First start**: join the unit's setup Wi-Fi, set a password, enter your
   Wi-Fi, calibrate, mark it commissioned, acknowledge to arm.
4. **Remote access**: follow [`docs/firebase-setup.md`](docs/firebase-setup.md) (about 15 minutes, once).
5. **Phone app**: [`mobile/README.md`](mobile/README.md).

   ```bash
   cd mobile
   npm install
   cp .env.example .env    # paste your Firebase web config
   npx expo start          # scan the QR code with Expo Go
   ```

## Safety

- The firmware has **not been tested on hardware yet**. Commission it on a
  supervised low-voltage test rig, with a 12 V lamp in place of the valve,
  following guide sections 16 and 17, before it controls water.
- Overfill protection does not rely on software: the float loop and emergency
  stop interrupt valve power through relay K1. Keep the independent mechanical
  float valve and a clear overflow path.
- The app and dashboard show the valve **command**. Without a flow sensor
  nothing can prove the valve physically closed.
- Remote control is off by default. When enabled at the unit, remote requests
  pass the same checks as local ones; an emergency stop can only be
  acknowledged at the unit, and calibration can only be changed there.
- A permanent house installation needs a valve rated for your water pressure
  and potable water, protected outdoor wiring, and qualified installers, as
  the guide describes.

## Known gaps

- The owner selected two meshing metal gears and measured the DM996 spline at
  5.81 mm OD. Spline tooth count, horn fit and metal journal/shaft interfaces
  remain unconfirmed; the [metal-drive brief](designs/DM996_Clamp_On_Manual_Override_V2/METAL_DRIVE_REQUIREMENTS.md)
  is for sourcing and quotation, not completed metal fabrication drawings.
- The [DM996 clamp-on actuator and separate cases](designs/DM996_Clamp_On_Manual_Override_V2/)
  are a mechanical prototype. The manual-release pin and adjustment ranges are
  geometry checked, not physically tested. Actual servo fit, loaded operation,
  and enclosure protection need physical checks. A servo ball valve can stay open
  after power removal, so it does not preserve the guide's normally closed
  valve interlock behavior; production firmware integration is not included.
- Hardware validation of the firmware (sensor frames, interlocks, valve timing).
- The Firebase rules test (`firebase/rules.test.mjs`) has not been run; it
  needs Java for the local emulator.
- A bare board on bench-test firmware 0.7.0 reports to the live Firebase
  project and the app shows its live data. No multi-user case has been tried.
- Filling times (one per day), the low-level fill and the settings PIN are
  tested as logic (firmware and app tests) and in the app's demo. Saving
  them from the app to a real unit has not been confirmed, and the unit has
  not been watched through a real window opening and closing or a real
  low-level fill.
- The database rules in `firebase/database.rules.json` were published to the
  live project on 19 November 2026. The unit still reports and the app still
  shows its data under them. A viewer saving with the PIN, and an owner
  sending a request, have not been tried under the new rules.
- App 0.9.0 (the redesign) was checked only in a desktop browser with the
  demo unit: widths 320 to 1024 px in a frame and a full window, light and
  dark. Not yet tried: a real unit, a real phone, Expo Go on Android or iOS,
  a screen reader, and the reduced-motion setting.
- App 0.10.0 (status line, red offline and fault strip, activity timeline)
  was checked in a desktop browser in dark mode only, at 360 and 390 px and
  at 1100 px, with the demo's offline and fault switch. The offline strip was
  also seen with the real bench unit while it was silent. A real fault, the
  power-saving "asleep" state and "this phone has no connection" were not
  seen; light mode was not looked at for the new parts.
- "My actions" in the Activity timeline lists only requests sent from this
  phone and is stored on this phone. Requests from another phone or from the
  unit's local page appear only as the unit's own events, and the unit's log
  does not say who sent them.
- The water-use figures on the Analytics tab are estimates from the level
  samples (the unit has no flow sensor) and have only been seen with the
  demo's sample data.
- The app is not installable as a web app (no manifest or offline cache),
  and the unit's own local page (`firmware/web/`) still has the old look.
- Valve on / off from the Dashboard tab, the top-up at the start of a filling
  time and the alarm-style time entry are tested as logic and in the app's
  demo, not against a real unit.
- Valve on from the app opens the valve remotely for up to
  `manualOpenMinutes` (5 by default, 15 at most) in any mode. The project
  guide only allows a manual open in Manual or Maintenance; this is listed
  under "Differences from the guide". The interlocks, stop level and time
  limit still apply, but nobody may be near the tank.
- The diagram's moving water follows the valve command. There is no flow
  sensor, so it cannot show whether water is really flowing.
- A low-level fill opens the valve outside the filling times. If the supply
  is off it gets no water: the valve stays open for `noProgressStopMinutes`
  (20 by default), closes, and tries again after `retryMinutes` (30), for as
  long as the tank stays that low.
- The settings PIN is 4 digits by default and shared: it limits who can
  change settings among people who already have access, nothing more.
- On 19 November 2026 the bench board came up with its saved settings
  erased after a reflash; the cause was not found. They were restored over
  USB and survived the next flash.
- The app's list of units is kept on each phone, not in the account, so a
  new phone starts empty. Switching was checked in a browser between the
  bench unit and an ID with no unit behind it; a second real unit has not
  been tried.
- The 12 V worm gear motor test bench in `motor-testing/` (wiring guide and
  sketch) has not been tried on hardware. The motor's exact model, gear
  ratio, wire colours and encoder pulse count are not confirmed.
- The DM996 servo test bench in `motor-testing/DM996_Servo/` runs on the
  board, but the servo has not yet been seen moving to the right angles (it
  browned out the board when powered from it). Its starting values (500 to 2500 µs for
  180°) are the usual ones, not confirmed for this servo.
- Power-saving sleep and firmware update over Wi-Fi have not been exercised
  on a board.
- Water-board (NWSDB) outage notices are researched, not built. The schedule
  has one window per day of the week; no per-date exceptions yet.
- Root certificates for Firebase are embedded in the firmware; the earliest
  expires in January 2028 and they will need refreshing in a firmware update
  before then.
- No push notifications yet: the app shows faults when opened.

## Project guide

[Download the complete project and Sri Lanka buying guide](documents/AquaGuard_ESP32_S3_Complete_Project_and_Sri_Lanka_Buying_Guide.docx)
(21 pages): component quantities and Sri Lankan supplier links, GPIO
assignments, RS485 and power wiring, the interlock and valve driver circuits,
calibration, control behaviour, commissioning and fault tests. Supplier
information and reference prices were reviewed on 13 November 2026; confirm
stock and delivered part specifications before buying.

## See the app without a phone

```bash
cd mobile
npm install
npx expo start --web
```

A browser tab opens. Choose **Open the demo with sample data** to explore every
tab with a simulated tank: no Firebase project, unit or phone needed. Narrow
the browser window (or use the browser's device toolbar) for a phone-sized
view. Details and emulator options are in [`mobile/README.md`](mobile/README.md).

## Latest update

**10 December 2026: metal-gear drive requirement and servo spline measurement.**
Recorded the owner's selection of two meshing metal gears and the measured
5.81 mm servo spline, and added a [workshop quotation brief](designs/DM996_Clamp_On_Manual_Override_V2/METAL_DRIVE_REQUIREMENTS.md).
The existing CAD remains a prototype reference while spline tooth count,
metal horn fit and machined interfaces are confirmed; no geometry or software
version changes were made for this documentation and measurement update.

**9 December 2026: clamp-on DM996 actuator with manual release, prototype 0.2.0.**
The [revised printable design](designs/DM996_Clamp_On_Manual_Override_V2/START_HERE.html)
retains the factory valve handle, mounts with two steel band clamps, and adjusts
for pipe diameter, height and handle reach. A steel pull pin disconnects the
arm for manual opening or closing while the protective servo housing stays
fitted; alignment pointers guide reconnection. CAD and sample slicing checks
are documented, but actual fit, torque and weather protection remain untested.

**9 December 2026: DM996 valve actuator and separate component cases.**
Added [editable CAD and printable files](designs/DM996_Half_Inch_Valve_Actuator/START_HERE.html)
for a 1.8:1 geared half-inch ball-valve actuator, five fit coupons and separate
controller, DC power/relay and rooftop sensor cases. Mesh, gear-interference and
slicer checks are included; physical fit and operation remain unverified, and
this servo mechanism needs a different power-loss closing strategy from the
original normally closed valve. Firmware, app and schema versions are unchanged
by the mechanical design work.

**10 December 2026: system picture always shown on phones (app 0.10.1).**
On a phone the "How it is connected" picture was folded away behind a Show
link at the bottom of the Dashboard. It is now always open and sits right
under the controls, as on wide screens. The red "no connection" strip also no
longer flashes for a moment while the app starts. Seen in a browser at 320,
390 and 430 px with the real bench unit, which was offline, so the moving
water was not seen at phone width.

**10 December 2026: system status line and activity details (app 0.10.0).**
The header now carries a moving status line: a heartbeat while the unit
reports, a red flat line when it is offline and a red jagged line for a
fault, with a red strip under the header that counts how long the unit has
been silent. Tapping it lists every check. Activity is now one timeline of
the unit's events and the requests sent from this phone, and each row opens
its details. Requests to the unit, the data layout and the firmware are
unchanged. Checked in a browser with the demo; details in
[`CHANGELOG.md`](CHANGELOG.md).

**9 December 2026: redesigned phone and web app (app 0.9.0).**
The app has a new look and layout built on one design system: a navy and
water-blue palette in light and dark, an animated tank as the centre of the
dashboard, a bottom navigation bar on phones and a folding sidebar on wide
screens. The screens are now Dashboard, Analytics, Automation, Activity and
Settings; every earlier function is still there, and Analytics adds water-use
estimates worked out from the recorded level. Requests to the unit, the data
layout and the firmware are unchanged. Checked in a browser with the demo
unit only, not yet against a real unit or on a phone. Details in
[`CHANGELOG.md`](CHANGELOG.md).
