// ESP32-S3 + L298N + 12 V worm gear motor with a two-channel Hall encoder:
// standalone bench test. Not part of the tank firmware.
//
// GPIO13 -> IN1, GPIO14 -> IN2, GPIO15 -> ENA (PWM speed, jumper removed).
// GPIO16 <- encoder A, GPIO17 <- encoder B. Encoder powered from 3V3, not 5 V.
// 10k from ENA to GND keeps the motor off while the ESP32 starts.
// Full wiring: ../Wiring_Guide.pdf
//
// Type a command and press Enter, 115200 baud:
//   f <percent>            turn forward at 0..100 % power (f alone = 50 %)
//   r <percent>            the same in reverse
//   s                      stop
//   m <degrees> <percent>  turn the output shaft by an angle (negative = reverse);
//                          needs the counts per turn set with n first
//   n <counts>             encoder counts for one turn of the output shaft
//   z                      set the position count to zero
//   p                      print the position and speed once
//   x 0|1                  no-movement protection off / on (on at start)
//   ?                      show the commands
//
// The motor is switched off at power-up, after 60 s of turning, when the
// encoder shows no movement for 1.5 s under power, and after every move.
//
// Works through either USB socket of the dev kit (native USB or UART/COM).

#include <Arduino.h>
#include <driver/gpio.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>

constexpr uint8_t IN1_PIN = 13;
constexpr uint8_t IN2_PIN = 14;
constexpr uint8_t PWM_PIN = 15;
constexpr uint8_t ENC_A_PIN = 16;
constexpr uint8_t ENC_B_PIN = 17;

constexpr uint32_t PWM_HZ = 20000;        // above hearing; fine for the L298N
constexpr uint8_t PWM_BITS = 8;
constexpr int16_t MAX_DUTY = 255;
constexpr uint32_t RAMP_MS = 4;           // one ramp step every 4 ms
constexpr int16_t RAMP_STEP = 2;          // so 0 to 100 % takes about half a second
constexpr uint32_t RUN_LIMIT_MS = 60000;
constexpr uint32_t STALL_MS = 1500;
constexpr int16_t STALL_MIN_DUTY = 77;    // only checked at 30 % power or more
constexpr int32_t WRONG_WAY_COUNTS = 40;
constexpr uint32_t STATUS_MS = 500;
constexpr float DEFAULT_PERCENT = 50.0f;
constexpr size_t LINE_BUFFER_SIZE = 48;

#if ARDUINO_USB_CDC_ON_BOOT
Stream* const PORTS[] = {&Serial, &Serial0};
#else
Stream* const PORTS[] = {&Serial};
#endif
constexpr size_t PORT_COUNT = sizeof(PORTS) / sizeof(PORTS[0]);

char lineBuffer[PORT_COUNT][LINE_BUFFER_SIZE];
size_t lineLength[PORT_COUNT] = {};

// Quadrature decoding: every edge of A and B counts, so one encoder pulse
// gives 4 counts. Index is (previous state << 2) | new state.
DRAM_ATTR const int8_t QUAD_TABLE[16] = {0, -1, 1, 0, 1, 0, 0, -1, -1, 0, 0, 1, 0, 1, -1, 0};
volatile int32_t encoderCount = 0;
volatile uint8_t encoderState = 0;

int16_t targetDuty = 0;    // signed: positive = forward
int16_t currentDuty = 0;
bool moving = false;       // an "m" move is in progress
bool moveForward = true;
int32_t moveTarget = 0;
int32_t runStartCount = 0;
uint32_t runStartMs = 0;
uint32_t lastRampMs = 0;
uint32_t lastStatusMs = 0;
uint32_t lastMovementMs = 0;
int32_t lastMovementCount = 0;
int32_t lastStatusCount = 0;
float countsPerTurn = 0.0f;  // 0 = not set yet
bool stallProtection = true;
bool wrongWayWarned = false;

void IRAM_ATTR encoderIsr() {
  const uint8_t state = (gpio_get_level(static_cast<gpio_num_t>(ENC_A_PIN)) << 1) |
                        gpio_get_level(static_cast<gpio_num_t>(ENC_B_PIN));
  encoderCount += QUAD_TABLE[(encoderState << 2) | state];
  encoderState = state;
}

void say(const char* format, ...) {
  char text[160];
  va_list args;
  va_start(args, format);
  vsnprintf(text, sizeof(text), format, args);
  va_end(args);
  for (Stream* port : PORTS) port->println(text);
}

void applyDuty(int16_t duty) {
  if (duty == 0) {
    ledcWrite(PWM_PIN, 0);
    digitalWrite(IN1_PIN, LOW);
    digitalWrite(IN2_PIN, LOW);
  } else {
    digitalWrite(IN1_PIN, duty > 0 ? HIGH : LOW);
    digitalWrite(IN2_PIN, duty > 0 ? LOW : HIGH);
    ledcWrite(PWM_PIN, static_cast<uint32_t>(abs(duty)));
  }
  currentDuty = duty;
}

void stopMotor(const char* reason) {
  targetDuty = 0;
  moving = false;
  applyDuty(0);
  if (reason != nullptr) say("Stopped: %s", reason);
}

int16_t percentToDuty(float percent) {
  if (percent < 0.0f) percent = 0.0f;
  if (percent > 100.0f) percent = 100.0f;
  return static_cast<int16_t>(percent * MAX_DUTY / 100.0f + 0.5f);
}

void startRun(int16_t duty) {
  const uint32_t now = millis();
  targetDuty = duty;
  runStartMs = now;
  runStartCount = encoderCount;
  lastMovementMs = now;
  lastMovementCount = runStartCount;
  wrongWayWarned = false;
}

void printStatus(float countsPerSecond) {
  const int32_t count = encoderCount;
  const int percent = static_cast<int>(lroundf(currentDuty * 100.0f / MAX_DUTY));
  if (countsPerTurn > 0.0f) {
    say("power %d %%  count %ld  angle %.1f deg  speed %.0f counts/s = %.2f RPM", percent,
        static_cast<long>(count), count * 360.0f / countsPerTurn, countsPerSecond,
        countsPerSecond * 60.0f / countsPerTurn);
  } else {
    say("power %d %%  count %ld  speed %.0f counts/s  (set counts per turn with n)", percent,
        static_cast<long>(count), countsPerSecond);
  }
}

void printHelp() {
  say("f <percent>  forward     r <percent>  reverse     s  stop");
  say("m <degrees> <percent>  turn by an angle (set n first)");
  say("n <counts>  counts per output turn     z  zero the count     p  print status");
  say("x 0|1  no-movement protection off/on     ?  this list");
}

void handleLine(char* line) {
  const char command = line[0];
  char* rest = line + 1;
  switch (command) {
    case 'f':
    case 'r': {
      char* end = nullptr;
      float percent = strtof(rest, &end);
      if (end == rest) percent = DEFAULT_PERCENT;
      const int16_t duty = percentToDuty(percent);
      moving = false;
      startRun(command == 'f' ? duty : -duty);
      say("%s at %d %%", command == 'f' ? "Forward" : "Reverse",
          static_cast<int>(lroundf(duty * 100.0f / MAX_DUTY)));
      break;
    }
    case 's':
      stopMotor("by command");
      break;
    case 'm': {
      float degrees = 0.0f;
      float percent = DEFAULT_PERCENT;
      const int found = sscanf(rest, "%f %f", &degrees, &percent);
      if (found < 1 || degrees == 0.0f) {
        say("Use: m <degrees> <percent>, for example m 90 40");
        break;
      }
      if (countsPerTurn <= 0.0f) {
        say("Set the counts per output turn first, for example n 4400");
        break;
      }
      const int16_t duty = percentToDuty(percent);
      if (duty == 0) {
        say("Power must be above 0 %%");
        break;
      }
      moveForward = degrees > 0.0f;
      startRun(moveForward ? duty : -duty);
      moveTarget = runStartCount + static_cast<int32_t>(lroundf(degrees / 360.0f * countsPerTurn));
      moving = true;
      say("Moving %.1f degrees (%ld counts)", degrees, static_cast<long>(moveTarget - runStartCount));
      break;
    }
    case 'n': {
      const float counts = strtof(rest, nullptr);
      if (counts < 1.0f) {
        say("Use: n <counts>, for example n 4400");
        break;
      }
      countsPerTurn = counts;
      say("Counts per output turn: %.1f", countsPerTurn);
      break;
    }
    case 'z':
      noInterrupts();
      encoderCount = 0;
      interrupts();
      runStartCount = 0;
      lastMovementCount = 0;
      lastStatusCount = 0;
      if (moving) stopMotor("count set to zero during a move");
      say("Count is zero");
      break;
    case 'p':
      printStatus(0.0f);
      break;
    case 'x':
      stallProtection = strtol(rest, nullptr, 10) != 0;
      say("No-movement protection %s", stallProtection ? "on" : "OFF: watch the motor yourself");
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
  // Motor off before anything else.
  digitalWrite(IN1_PIN, LOW);
  digitalWrite(IN2_PIN, LOW);
  pinMode(IN1_PIN, OUTPUT);
  pinMode(IN2_PIN, OUTPUT);
  digitalWrite(PWM_PIN, LOW);
  pinMode(PWM_PIN, OUTPUT);
  ledcAttach(PWM_PIN, PWM_HZ, PWM_BITS);
  ledcWrite(PWM_PIN, 0);

  pinMode(ENC_A_PIN, INPUT_PULLUP);
  pinMode(ENC_B_PIN, INPUT_PULLUP);
  encoderState = (digitalRead(ENC_A_PIN) << 1) | digitalRead(ENC_B_PIN);
  attachInterrupt(digitalPinToInterrupt(ENC_A_PIN), encoderIsr, CHANGE);
  attachInterrupt(digitalPinToInterrupt(ENC_B_PIN), encoderIsr, CHANGE);

  Serial.begin(115200);
#if ARDUINO_USB_CDC_ON_BOOT
  Serial0.begin(115200);
#endif
  delay(300);
  say("DC worm gear motor test. Motor is off. Type ? for the commands.");
}

void loop() {
  for (size_t i = 0; i < PORT_COUNT; ++i) readPort(i);

  const uint32_t now = millis();
  const int32_t count = encoderCount;

  // A move ends when the count reaches its target.
  if (moving && targetDuty != 0) {
    const bool reached = targetDuty > 0 ? count >= moveTarget : count <= moveTarget;
    if (reached) targetDuty = 0;
  }

  // Ramp the power towards the target; the direction changes only at zero.
  if (now - lastRampMs >= RAMP_MS) {
    lastRampMs = now;
    if (currentDuty != targetDuty) {
      int16_t next = currentDuty;
      if (targetDuty == 0 && moving) {
        next = 0;  // end of a move: cut the power at once
      } else if (currentDuty < targetDuty) {
        next = min<int16_t>(currentDuty + RAMP_STEP, targetDuty);
      } else {
        next = max<int16_t>(currentDuty - RAMP_STEP, targetDuty);
      }
      // Always pass through zero when reversing, and measure travel from there.
      if ((currentDuty > 0 && next < 0) || (currentDuty < 0 && next > 0)) next = 0;
      if (currentDuty == 0 && next != 0) {
        runStartCount = count;
        lastMovementCount = count;
        lastMovementMs = now;
      }
      applyDuty(next);
    }
  }

  if (currentDuty != 0) {
    if (count != lastMovementCount) {
      lastMovementCount = count;
      lastMovementMs = now;
    }
    const int32_t travelled = count - runStartCount;
    const bool wrongWay = currentDuty > 0 ? travelled < -WRONG_WAY_COUNTS : travelled > WRONG_WAY_COUNTS;
    if (now - runStartMs >= RUN_LIMIT_MS) {
      stopMotor("60 second limit");
    } else if (stallProtection && abs(currentDuty) >= STALL_MIN_DUTY && now - lastMovementMs >= STALL_MS) {
      stopMotor("no encoder movement for 1.5 s. Motor blocked, no 12 V, or encoder not connected "
                "(x 0 switches this check off)");
    } else if (wrongWay && moving) {
      stopMotor("the count runs backwards. Swap encoder wires A and B, then try again");
    } else if (wrongWay && !wrongWayWarned) {
      wrongWayWarned = true;
      say("Note: the count goes down while turning forward. Swap encoder wires A and B.");
    }
  } else if (moving && targetDuty == 0) {
    // Power is off; wait for the shaft to settle, then report where it ended.
    if (count != lastMovementCount) {
      lastMovementCount = count;
      lastMovementMs = now;
    } else if (now - lastMovementMs >= 300) {
      moving = false;
      say("Move finished: %ld counts past the target", static_cast<long>(
          moveForward ? count - moveTarget : moveTarget - count));
      printStatus(0.0f);
    }
  }

  if (now - lastStatusMs >= STATUS_MS) {
    const float seconds = (now - lastStatusMs) / 1000.0f;
    const float countsPerSecond = (count - lastStatusCount) / seconds;
    lastStatusMs = now;
    lastStatusCount = count;
    if (currentDuty != 0) printStatus(countsPerSecond);
  }
}
