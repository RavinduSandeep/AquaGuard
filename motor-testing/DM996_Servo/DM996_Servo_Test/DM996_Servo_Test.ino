// ESP32-S3 + DM996 servo: standalone bench test. Not part of the tank firmware.
//
// GPIO13 -> servo signal wire (orange / yellow / white).
// Servo red wire -> its own 5 V to 6 V supply (2 A or more), NOT the ESP32.
// Servo brown / black wire -> supply negative AND an ESP32 GND pin.
// Details and the test page: ../README.md
//
// A servo has no feedback wire. Everything shown is the position the board is
// asking for, not a measurement of where the horn really is.
//
// Type a command and press Enter, 115200 baud:
//   a <degrees>              go to an angle (0 .. the range set with c)
//   u <microseconds>         send a raw pulse width, 400 .. 2600
//   v <degrees per second>   how fast to move; 0 = as fast as the servo can
//   c <lowUs> <highUs> <degrees>   calibration: the pulse at 0 degrees, the
//                            pulse at the far end, and the angle between them
//   w <from> <to> <pauseMs>  sweep back and forth between two angles
//   s                        stop a sweep and stay here
//   o                        off: stop sending pulses
//   p                        print the position once
//   t 0|1                    position reports 20 times a second (for the page)
//   ?                        show the commands
//
// No pulses are sent until the first a, u or w command, so the servo does not
// jump when the board starts. The first move is always at the servo's own
// full speed, because the board cannot know where the horn is.
//
// Works through either USB socket of the dev kit (native USB or UART/COM).

#include <Arduino.h>
#include <math.h>
#include <stdarg.h>
#include <stdio.h>

constexpr uint8_t SERVO_PIN = 13;
constexpr uint32_t FRAME_HZ = 50;          // one pulse every 20 ms
constexpr uint8_t PWM_BITS = 14;
constexpr float HARD_MIN_US = 400.0f;      // nothing outside this is ever sent
constexpr float HARD_MAX_US = 2600.0f;
constexpr float MIN_SPAN_US = 200.0f;
constexpr float MAX_SPEED = 1000.0f;       // degrees per second
constexpr uint32_t FRAME_MS = 1000 / FRAME_HZ;
constexpr uint32_t STATUS_MS = 50;
constexpr size_t LINE_BUFFER_SIZE = 48;

#if ARDUINO_USB_CDC_ON_BOOT
Stream* const PORTS[] = {&Serial, &Serial0};
#else
Stream* const PORTS[] = {&Serial};
#endif
constexpr size_t PORT_COUNT = sizeof(PORTS) / sizeof(PORTS[0]);

char lineBuffer[PORT_COUNT][LINE_BUFFER_SIZE];
size_t lineLength[PORT_COUNT] = {};

// Calibration: lowUs is the pulse at 0 degrees, highUs the pulse at rangeDeg.
// These starting values are the usual ones for this kind of servo, not
// confirmed for any particular unit.
float lowUs = 500.0f;
float highUs = 2500.0f;
float rangeDeg = 180.0f;
float speedDeg = 90.0f;      // degrees per second; 0 = no limit

float currentUs = 1500.0f;
float targetUs = 1500.0f;
bool pulsesOn = false;
bool sweeping = false;
float sweepFromUs = 0.0f;
float sweepToUs = 0.0f;
uint32_t sweepPauseMs = 500;
uint32_t arrivedMs = 0;
bool watch = false;
uint32_t lastFrameMs = 0;
uint32_t lastStatusMs = 0;

void say(const char* format, ...) {
  char text[160];
  va_list args;
  va_start(args, format);
  vsnprintf(text, sizeof(text), format, args);
  va_end(args);
  for (Stream* port : PORTS) port->println(text);
}

float usToDeg(float us) { return (us - lowUs) / (highUs - lowUs) * rangeDeg; }
float degToUs(float deg) { return lowUs + deg / rangeDeg * (highUs - lowUs); }

void writePulse(float us) {
  ledcWrite(SERVO_PIN, static_cast<uint32_t>(lroundf(us * (1UL << PWM_BITS) * FRAME_HZ / 1000000.0f)));
}

void goTo(float us) {
  us = constrain(us, HARD_MIN_US, HARD_MAX_US);
  targetUs = us;
  if (!pulsesOn) {
    // Position unknown until now: the servo goes there at its own speed.
    currentUs = us;
    pulsesOn = true;
    writePulse(currentUs);
  }
}

void switchOff() {
  sweeping = false;
  pulsesOn = false;
  ledcWrite(SERVO_PIN, 0);
}

void printStatus() {
  if (pulsesOn) {
    say("angle %.1f deg  pulse %.0f us  (range %.0f deg = %.0f..%.0f us, speed %.0f deg/s)",
        usToDeg(currentUs), currentUs, rangeDeg, lowUs, highUs, speedDeg);
  } else {
    say("off, no pulses  (range %.0f deg = %.0f..%.0f us, speed %.0f deg/s)", rangeDeg, lowUs,
        highUs, speedDeg);
  }
}

void sendStatus() {
  say("@st us=%ld target=%ld on=%d sweep=%d low=%ld high=%ld range=%ld speed=%ld",
      lroundf(currentUs), lroundf(targetUs), pulsesOn ? 1 : 0, sweeping ? 1 : 0, lroundf(lowUs),
      lroundf(highUs), lroundf(rangeDeg), lroundf(speedDeg));
}

void printHelp() {
  say("a <deg>  go to an angle        u <us>  raw pulse width, 400..2600");
  say("v <deg/s>  speed, 0 = fastest  c <lowUs> <highUs> <deg>  calibration");
  say("w <from> <to> <pauseMs>  sweep  s  stop the sweep   o  off (no pulses)");
  say("p  print the position          ?  this list");
}

void handleLine(char* line) {
  const char command = line[0];
  float a = 0.0f, b = 0.0f, c = 0.0f;
  const int found = sscanf(line + 1, "%f %f %f", &a, &b, &c);
  switch (command) {
    case 'a':
      if (found < 1) { say("Use: a <degrees>, for example a 90"); break; }
      sweeping = false;
      a = constrain(a, 0.0f, rangeDeg);
      goTo(degToUs(a));
      if (!watch) say("Going to %.1f deg (%.0f us)", a, targetUs);
      break;
    case 'u':
      if (found < 1) { say("Use: u <microseconds>, for example u 1500"); break; }
      sweeping = false;
      goTo(a);
      if (!watch) say("Pulse %.0f us", targetUs);
      break;
    case 'v':
      if (found < 1 || a < 0.0f) { say("Use: v <degrees per second>, 0 = fastest"); break; }
      speedDeg = min(a, MAX_SPEED);
      if (!watch) say("Speed %.0f deg/s", speedDeg);
      break;
    case 'c':
      if (found < 3 || a < HARD_MIN_US || b > HARD_MAX_US || b - a < MIN_SPAN_US || c < 10.0f || c > 360.0f) {
        say("Use: c <lowUs> <highUs> <degrees>, for example c 500 2500 180");
        break;
      }
      lowUs = a;
      highUs = b;
      rangeDeg = c;
      sweeping = false;
      say("Calibration: 0 deg = %.0f us, %.0f deg = %.0f us", lowUs, rangeDeg, highUs);
      break;
    case 'w':
      if (found < 2) { a = 0.0f; b = rangeDeg; }
      if (found < 3) c = 500.0f;
      sweepFromUs = degToUs(constrain(a, 0.0f, rangeDeg));
      sweepToUs = degToUs(constrain(b, 0.0f, rangeDeg));
      sweepPauseMs = static_cast<uint32_t>(constrain(c, 100.0f, 10000.0f));
      sweeping = true;
      arrivedMs = 0;
      goTo(sweepFromUs);
      say("Sweeping. s stops it.");
      break;
    case 's':
      sweeping = false;
      targetUs = currentUs;
      say("Stopped");
      break;
    case 'o':
      switchOff();
      say("Off: no pulses. Some digital servos keep holding until their power is removed.");
      break;
    case 'p':
      printStatus();
      break;
    case 't':
      watch = found >= 1 && a != 0.0f;
      break;
    case '?':
      printHelp();
      break;
    default:
      say("Unknown command. Type ? for the list.");
  }
}

void readPort(size_t index) {
  Stream* port = PORTS[index];
  while (port->available() > 0) {
    const char c = static_cast<char>(port->read());
    if (c == '\n' || c == '\r') {
      if (lineLength[index] > 0) {
        lineBuffer[index][lineLength[index]] = '\0';
        lineLength[index] = 0;
        handleLine(lineBuffer[index]);
      }
    } else if (lineLength[index] < LINE_BUFFER_SIZE - 1) {
      lineBuffer[index][lineLength[index]++] = c;
    }
  }
}

void setup() {
  digitalWrite(SERVO_PIN, LOW);
  pinMode(SERVO_PIN, OUTPUT);
  ledcAttach(SERVO_PIN, FRAME_HZ, PWM_BITS);
  ledcWrite(SERVO_PIN, 0);

  Serial.begin(115200);
#if ARDUINO_USB_CDC_ON_BOOT
  Serial0.begin(115200);
#endif
  delay(300);
  say("DM996 servo test. No pulses yet. Type ? for the commands.");
}

void loop() {
  for (size_t i = 0; i < PORT_COUNT; ++i) readPort(i);

  const uint32_t now = millis();
  if (now - lastFrameMs >= FRAME_MS) {
    lastFrameMs = now;
    if (pulsesOn && currentUs != targetUs) {
      const float step = speedDeg <= 0.0f
          ? HARD_MAX_US
          : speedDeg * (highUs - lowUs) / rangeDeg * FRAME_MS / 1000.0f;
      currentUs = targetUs > currentUs ? min(currentUs + step, targetUs) : max(currentUs - step, targetUs);
      writePulse(currentUs);
    } else if (pulsesOn && sweeping) {
      if (arrivedMs == 0) arrivedMs = now | 1;
      if (now - arrivedMs >= sweepPauseMs) {
        targetUs = targetUs == sweepFromUs ? sweepToUs : sweepFromUs;
        arrivedMs = 0;
      }
    }
  }

  if (watch && now - lastStatusMs >= STATUS_MS) {
    lastStatusMs = now;
    sendStatus();
  }
}
