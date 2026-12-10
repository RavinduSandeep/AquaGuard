// Run with: npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  describeCommand,
  describeEvent,
  parseActions,
  systemChecks,
  systemState,
  drainRate,
  eventTone,
  fillsFrom,
  formatAgo,
  levelState,
  peakHour,
  usageByDay,
  wifiQuality,
  buildPatch,
  describeWindow,
  formatClock,
  formatUtcOffset,
  pinLooksValid,
  scheduleAllows,
  scheduleFromConfig,
  schedulePatch,
  stepClock,
  unitClock,
  windowSegments,
  type Schedule,
  dayKeys,
  draftFromConfig,
  formatDuration,
  headline,
  isSleeping,
  humanize,
  isOnline,
  levelIsCurrent,
  applyOnTime,
  commonOnTime,
  copyDay,
  formatLength,
  from12h,
  parseOnTime,
  setDayStart,
  to12h,
  groupDays,
  MAX_SAVED_UNITS,
  normalizeDeviceId,
  parseSavedUnits,
  removeUnit,
  unitLabel,
  upsertUnit,
  parseDay,
  splitAtGaps,
  summarize,
  type DeviceConfig,
  type DeviceStatus,
} from './logic.ts';

const baseStatus: DeviceStatus = {
  schema: 1,
  fw: '0.1.0',
  deviceId: 'ag-1a2b3c',
  tankName: 'Roof tank',
  uptimeS: 100,
  ts: 0,
  updatedAt: 1_000_000,
  level: { valid: true, percent: 75, litres: 750, distanceCm: 62.5, ageMs: 100 },
  mode: 'AUTO',
  phase: 'IDLE',
  armed: true,
  commissioned: true,
  remoteControl: true,
  muted: false,
  valve: { commanded: false, fillRuntimeS: 0, manualRemainingS: 0, openBlocker: 'NONE', fillCount: 0, lastFillS: 0 },
  inputs: { floatHealthy: true, estopHealthy: true, k1Enabled: true },
};

const baseConfig: DeviceConfig = {
  tankName: 'Roof tank',
  usableCapacityLitres: 1000,
  startFillPercent: 35,
  stopFillPercent: 90,
  highHighPercent: 95,
  maximumFillMinutes: 120,
  progressWindowMinutes: 10,
  minRisePercent: 1,
  noProgressStopMinutes: 20,
  autoRetry: false,
  retryMinutes: 30,
  manualOpenMinutes: 5,
  maintenanceMinutes: 10,
  ledBrightnessPercent: 20,
  buzzerEnabled: true,
  fullDistanceCm: 35,
  emptyDistanceCm: 145,
  validDistanceMinCm: 30,
  validDistanceMaxCm: 600,
  commissioned: true,
};

test('online only while status updates keep arriving', () => {
  assert.equal(isOnline(baseStatus, 1_005_000), true);
  assert.equal(isOnline(baseStatus, 1_020_000), false);
  assert.equal(isOnline(null, 1_000_000), false);
  assert.equal(isOnline({ ...baseStatus, updatedAt: undefined }, 1_000_000), false);
});

test('a level is never shown as current when offline or stale', () => {
  assert.equal(levelIsCurrent(baseStatus, true), true);
  assert.equal(levelIsCurrent(baseStatus, false), false);
  assert.equal(levelIsCurrent({ ...baseStatus, level: { valid: false, percent: 75 } }, true), false);
  assert.equal(levelIsCurrent({ ...baseStatus, level: undefined }, true), false);
});

test('a unit that announced a sleep is shown as asleep, then as offline', () => {
  const t0 = 1_800_000_000_000;
  const asleep = { ...baseStatus, updatedAt: t0, power: { sleepMinutes: 10, sleepUntil: t0 / 1000 + 600 } };
  assert.equal(isSleeping(asleep, t0 + 5_000), false); // still reporting
  assert.equal(isSleeping(asleep, t0 + 300_000), true);
  assert.match(headline(asleep, false, t0 + 300_000).text, /Power saving/);
  assert.equal(levelIsCurrent(asleep, false), false); // the level is still not shown as current
  assert.equal(isSleeping(asleep, t0 + 600_000 + 121_000), false); // missed its wake: offline
  assert.equal(headline(asleep, false, t0 + 600_000 + 121_000).tone, 'muted');
  assert.equal(isSleeping({ ...baseStatus, updatedAt: t0 }, t0 + 300_000), false);
});

test('headline puts faults first and tolerates missing arrays', () => {
  assert.deepEqual(headline(baseStatus, true), { tone: 'ok', text: 'Monitoring' });
  assert.equal(headline({ ...baseStatus, faults: ['EMERGENCY_STOP'], armed: false }, true).tone, 'bad');
  assert.equal(headline({ ...baseStatus, faults: ['EMERGENCY_STOP'] }, true).text, 'Emergency stop');
  assert.equal(headline({ ...baseStatus, armed: false }, true).tone, 'warn');
  assert.equal(headline({ ...baseStatus, faults: ['EMERGENCY_STOP'] }, false).tone, 'muted');
  assert.equal(headline(null, false).tone, 'muted');
  assert.equal(
    headline({ ...baseStatus, valve: { ...baseStatus.valve, commanded: true } }, true).text,
    'Filling (commanded)',
  );
});

test('humanize', () => {
  assert.equal(humanize('REMOTE_DISABLED'), 'Remote control is switched off at the unit');
  assert.equal(humanize('SOME_NEW_CODE'), 'Some new code');
  assert.equal(humanize(undefined), '');
});

test('formatDuration', () => {
  assert.equal(formatDuration(42), '42 s');
  assert.equal(formatDuration(125), '2 min 5 s');
  assert.equal(formatDuration(3 * 3600 + 120), '3 h 2 min');
  assert.equal(formatDuration(3 * 86400 + 3600), '3 d 1 h');
});

test('dayKeys covers the window across a month boundary in UTC', () => {
  const now = Date.UTC(2026, 10, 1, 2, 0); // 1 Nov 2026 02:00 UTC
  assert.deepEqual(dayKeys(now, 24), ['20261031', '20261101']);
  assert.deepEqual(dayKeys(now, 1), ['20261101']);
  assert.equal(dayKeys(now, 24 * 7).length, 8);
});

test('parseDay sorts, clamps and skips malformed samples', () => {
  const points = parseDay('20261113', {
    '0010': { p: 50.5, v: 0 },
    '0005': { p: 140, v: 1 },
    bad: { p: 1 },
    '0015': { v: 1 },
  });
  assert.equal(points.length, 2);
  assert.equal(points[0].t, Date.UTC(2026, 10, 13, 0, 5));
  assert.equal(points[0].p, 100);
  assert.equal(points[0].v, 1);
  assert.equal(points[1].p, 50.5);
  assert.deepEqual(parseDay('nonsense', {}), []);
  assert.deepEqual(parseDay('20261113', null), []);
});

test('splitAtGaps breaks the line where samples are missing', () => {
  const m = 60_000;
  const pts = [0, 5, 10, 60, 65].map((x) => ({ t: x * m, p: 50, v: 0 as const }));
  const runs = splitAtGaps(pts);
  assert.equal(runs.length, 2);
  assert.equal(runs[0].length, 3);
  assert.equal(runs[1].length, 2);
  assert.deepEqual(splitAtGaps([]), []);
});

test('summarize counts fills by rising edges', () => {
  const pts = [40, 36, 45, 70, 90, 88, 34, 50].map((p, i) => ({
    t: i * 300_000,
    p,
    v: (i >= 2 && i <= 3) || i === 7 ? (1 as const) : (0 as const),
  }));
  const s = summarize(pts)!;
  assert.equal(s.min.p, 34);
  assert.equal(s.max.p, 90);
  assert.equal(s.fills, 2);
  assert.equal(s.last.p, 50);
  assert.equal(summarize([]), null);
});

test('buildPatch sends only what changed', () => {
  const draft = draftFromConfig(baseConfig);
  assert.deepEqual(buildPatch(baseConfig, draft), { patch: {} });
  draft.stopFillPercent = '85';
  draft.buzzerEnabled = false;
  draft.tankName = '  Kitchen tank ';
  assert.deepEqual(buildPatch(baseConfig, draft), {
    patch: { stopFillPercent: 85, buzzerEnabled: false, tankName: 'Kitchen tank' },
  });
});

test('buildPatch never includes calibration, even if the draft was altered', () => {
  const draft = draftFromConfig(baseConfig);
  draft.fullDistanceCm = '10';
  draft.commissioned = false;
  assert.deepEqual(buildPatch(baseConfig, draft), { patch: {} });
});

test('buildPatch rejects bad input with a readable reason', () => {
  const bad = (change: Record<string, string | boolean>) =>
    buildPatch(baseConfig, { ...draftFromConfig(baseConfig), ...change }).error;
  assert.match(bad({ stopFillPercent: 'abc' })!, /must be a number/);
  assert.match(bad({ maximumFillMinutes: '500' })!, /at most 120/);
  assert.match(bad({ maximumFillMinutes: '10.5' })!, /whole number/);
  assert.match(bad({ startFillPercent: '90' })!, /below stop/);
  assert.match(bad({ stopFillPercent: '95' })!, /below the high-high/);
  assert.match(bad({ tankName: '   ' })!, /cannot be empty/);
  assert.match(bad({ noProgressStopMinutes: '5' })!, /warning time/);
  assert.equal(bad({ minRisePercent: '1,5' }), undefined); // decimal comma accepted
});

test('normalizeDeviceId', () => {
  assert.equal(normalizeDeviceId(' AG-1A2B3C '), 'ag-1a2b3c');
  assert.equal(normalizeDeviceId('ag-12'), null);
  assert.equal(normalizeDeviceId('../users'), null);
});

const week = (start: number, end: number): Schedule => ({
  enabled: true,
  days: Array.from({ length: 7 }, () => ({ on: true, start, end })),
  lowLevel: 15,
  topUp: false,
});
const nights = week(0, 480);

test('clock times are shown in 12-hour form', () => {
  assert.equal(formatClock(0), '12:00 am');
  assert.equal(formatClock(480), '8:00 am');
  assert.equal(formatClock(720), '12:00 pm');
  assert.equal(formatClock(810), '1:30 pm');
  assert.equal(formatClock(1439), '11:59 pm');
  assert.equal(stepClock(0, -30), 1410);
  assert.equal(stepClock(1425, 30), 15);
});

test('a filling time is described, including one that runs past midnight', () => {
  assert.equal(describeWindow(0, 480), '12:00 am to 8:00 am (8 h)');
  assert.equal(describeWindow(1320, 330), '10:00 pm to 5:30 am next day (7 h 30 min)');
  assert.deepEqual(windowSegments(360, 720), [{ from: 0.25, to: 0.5 }]);
  assert.deepEqual(windowSegments(1080, 360), [{ from: 0, to: 0.25 }, { from: 0.75, to: 1 }]);
  assert.deepEqual(windowSegments(1080, 0), [{ from: 0.75, to: 1 }]);
});

test('the schedule rule matches the unit', () => {
  assert.equal(scheduleAllows({ ...nights, enabled: false }, 3, 800), true);
  assert.equal(scheduleAllows(nights, 3, 479), true);
  assert.equal(scheduleAllows(nights, 3, 480), false);
  // Monday to Friday 10 pm to 5 am, weekend 9 am to 11 am.
  const late = week(1320, 300);
  late.days[0] = { on: true, start: 540, end: 660 };
  late.days[6] = { on: true, start: 540, end: 660 };
  assert.equal(scheduleAllows(late, 4, 1380), true);
  assert.equal(scheduleAllows(late, 6, 240), true); // Saturday early: Friday's window
  assert.equal(scheduleAllows(late, 0, 240), false); // Sunday early: Saturday's did not wrap
  assert.equal(scheduleAllows(late, 6, 600), true);
});

test('each day has its own filling time and can be switched off', () => {
  const s = week(0, 480);
  s.days[3] = { on: true, start: 1080, end: 1260 }; // Wednesday evening
  s.days[2] = { on: false, start: 1320, end: 300 }; // Tuesday off
  assert.equal(scheduleAllows(s, 3, 1100), true);
  assert.equal(scheduleAllows(s, 3, 100), false);
  assert.equal(scheduleAllows(s, 4, 1100), false);
  assert.equal(scheduleAllows(s, 2, 100), false);
  assert.equal(scheduleAllows(s, 2, 1380), false);
  assert.equal(scheduleAllows(s, 3, 240), false); // an off day's window does not run into the next day
});

test('days that share a filling time are grouped for the summary', () => {
  assert.deepEqual(groupDays(week(0, 480)).map((g) => g.label), ['Every day']);
  const s = week(0, 480);
  s.days[6] = { on: true, start: 600, end: 900 };
  s.days[0] = { on: true, start: 600, end: 900 };
  assert.deepEqual(groupDays(s).map((g) => g.label), ['Mon to Fri', 'Sat, Sun']);
  s.days[3] = { on: false, start: 0, end: 480 };
  assert.deepEqual(groupDays(s).map((g) => g.label), ['Mon, Tue, Thu, Fri', 'Wed', 'Sat, Sun']);
  assert.deepEqual(copyDay(s, 6, [1, 2]).days[2], { on: true, start: 600, end: 900 });
});

test('the unit clock follows its UTC offset', () => {
  const mondayUtc = Date.UTC(2026, 10, 16, 0, 0);
  assert.deepEqual(unitClock(mondayUtc, 330), { dayOfWeek: 1, minuteOfDay: 330 });
  assert.deepEqual(unitClock(mondayUtc, -60), { dayOfWeek: 0, minuteOfDay: 1380 });
  assert.equal(formatUtcOffset(330), 'UTC+5:30');
  assert.equal(formatUtcOffset(-480), 'UTC-8');
  assert.equal(formatUtcOffset(0), 'UTC+0');
});

test('schedule changes become a patch of only what changed', () => {
  const config: DeviceConfig = { scheduleEnabled: false, scheduleDays: 127, startFillPercent: 35, lowLevelFillPercent: 15 };
  for (const key of ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']) {
    config[`${key}StartMin`] = 0;
    config[`${key}EndMin`] = 480;
  }
  assert.equal(scheduleFromConfig({ tankName: 'old firmware' }), null);
  assert.equal(scheduleFromConfig({ scheduleEnabled: true, weekdayStartMin: 0 }), null); // firmware 0.5: no per-day times
  const current = scheduleFromConfig(config)!;
  assert.equal(current.lowLevel, 15);
  assert.deepEqual(schedulePatch(config, current).patch, {});

  const draft: Schedule = { ...current, enabled: true, days: current.days.map((d) => ({ ...d })), lowLevel: 20 };
  draft.days[6].end = 600;
  draft.days[2].on = false;
  assert.deepEqual(schedulePatch(config, draft).patch, { scheduleEnabled: true, scheduleDays: 127 - 4, satEndMin: 600, lowLevelFillPercent: 20 });

  draft.days[1].end = 0;
  assert.match(schedulePatch(config, draft).error!, /Monday/);
  draft.days[1].end = 480;
  assert.match(schedulePatch(config, { ...draft, lowLevel: 35 }).error!, /below the start point/);
  assert.deepEqual(schedulePatch(config, { ...current, lowLevel: 0 }).patch, { lowLevelFillPercent: 0 });
  const none: Schedule = { ...current, enabled: true, days: current.days.map((d) => ({ ...d, on: false })) };
  assert.match(schedulePatch(config, none).error!, /at least one day/);
});

test('the PIN must be 4 to 8 digits', () => {
  assert.equal(pinLooksValid('4211'), true);
  assert.equal(pinLooksValid('12345678'), true);
  assert.equal(pinLooksValid('421'), false);
  assert.equal(pinLooksValid('42 11'), false);
  assert.equal(pinLooksValid('abcd'), false);
});

test('waiting for a filling time is the headline', () => {
  const waiting = { ...baseStatus, schedule: { clockKnown: true, open: false, waiting: true } };
  assert.equal(headline(waiting, true).tone, 'info');
  assert.match(headline(waiting, true).text, /waiting for the next filling time/);
});

test('saved units: stored list is read defensively', () => {
  assert.deepEqual(parseSavedUnits(null), []);
  assert.deepEqual(parseSavedUnits('not json'), []);
  assert.deepEqual(parseSavedUnits('{"id":"ag-1a2b3c"}'), []);
  assert.deepEqual(
    parseSavedUnits(JSON.stringify([{ id: 'AG-1A2B3C', name: ' Roof tank ' }, { id: '../users' }, { id: 'ag-1a2b3c', name: 'Twice' }, 7, { id: 'ag-000002' }])),
    [
      { id: 'ag-1a2b3c', name: 'Roof tank' },
      { id: 'ag-000002', name: '' },
    ],
  );
});

test('saved units: add, rename, remove', () => {
  let list = upsertUnit([], 'ag-000001', 'Roof tank');
  list = upsertUnit(list, 'ag-000002');
  assert.deepEqual(list.map(unitLabel), ['Roof tank', 'ag-000002']);

  // A unit that has not reported yet never wipes a saved name.
  assert.equal(upsertUnit(list, 'ag-000001'), list);
  assert.equal(upsertUnit(list, 'ag-000001', 'Roof tank'), list);

  list = upsertUnit(list, 'ag-000002', 'Garden tank');
  assert.deepEqual(list.map(unitLabel), ['Roof tank', 'Garden tank']); // order kept

  list = removeUnit(list, 'ag-000001');
  assert.deepEqual(list, [{ id: 'ag-000002', name: 'Garden tank' }]);
});

test('saved units: the list is capped', () => {
  let list: ReturnType<typeof parseSavedUnits> = [];
  for (let i = 0; i < MAX_SAVED_UNITS + 3; i++) list = upsertUnit(list, `ag-${i.toString(16).padStart(6, '0')}`);
  assert.equal(list.length, MAX_SAVED_UNITS);
});

test('alarm-clock time entry', () => {
  assert.deepEqual(to12h(0), { hour: 12, minute: 0, pm: false });
  assert.deepEqual(to12h(810), { hour: 1, minute: 30, pm: true });
  assert.deepEqual(to12h(720), { hour: 12, minute: 0, pm: true });
  assert.equal(from12h('12', '00', false), 0);
  assert.equal(from12h('12', '5', true), 725);
  assert.equal(from12h('5', '30', false), 330);
  assert.equal(from12h('11', '59', true), 1439);
  assert.equal(from12h('', '30', false), null);
  assert.equal(from12h('0', '30', false), null);
  assert.equal(from12h('13', '00', false), null);
  assert.equal(from12h('5', '60', false), null);
  assert.equal(from12h('5', 'x', false), null);
  for (const m of [0, 1, 59, 60, 719, 720, 721, 1439]) {
    const t = to12h(m);
    assert.equal(from12h(String(t.hour), String(t.minute), t.pm), m);
  }
});

test('one valve-on time for every day, entered with the start time only', () => {
  let s = week(0, 480);
  assert.equal(commonOnTime(s), 480);
  s.days[2].end = 600;
  assert.equal(commonOnTime(s), null);

  s = applyOnTime(s, 10);
  assert.equal(commonOnTime(s), 10);
  assert.deepEqual(s.days[2], { on: true, start: 0, end: 10 });

  s = setDayStart(s, 5, 330); // Friday 5:30 am
  assert.deepEqual(s.days[5], { on: true, start: 330, end: 340 });
  assert.equal(commonOnTime(s), 10);

  s = setDayStart(s, 6, 1435); // runs past midnight
  assert.deepEqual(s.days[6], { on: true, start: 1435, end: 5 });
  assert.equal(commonOnTime(s), 10);

  assert.equal(commonOnTime(applyOnTime(s, 0)), 1); // never an empty filling time
  assert.equal(commonOnTime(applyOnTime(s, 5000)), 1439);

  assert.equal(parseOnTime('', '10'), 10);
  assert.equal(parseOnTime('1', '30'), 90);
  assert.equal(parseOnTime('2', ''), 120);
  assert.equal(parseOnTime('0', '0'), null);
  assert.equal(parseOnTime('1', '60'), null);
  assert.equal(parseOnTime('24', '0'), null);
  assert.equal(formatLength(10), '10 min');
  assert.equal(formatLength(90), '1 h 30 min');
});

test('the top-up setting is only sent to units that have it', () => {
  const config: DeviceConfig = { scheduleEnabled: true, scheduleDays: 127, startFillPercent: 35, lowLevelFillPercent: 15 };
  for (const key of ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']) {
    config[`${key}StartMin`] = 0;
    config[`${key}EndMin`] = 480;
  }
  const old = scheduleFromConfig(config)!;
  assert.equal(old.topUp, false);
  assert.deepEqual(schedulePatch(config, { ...old, topUp: true }).patch, {});
  const withIt = { ...config, fillAtWindowStart: false };
  assert.deepEqual(schedulePatch(withIt, { ...scheduleFromConfig(withIt)!, topUp: true }).patch, { fillAtWindowStart: true });
});

// ------------------------------------------------------------- water use

const MIN5 = 300_000;
/** Samples every 5 minutes from a list of [percent, valve]. */
const series = (rows: [number, 0 | 1][], t0 = Date.UTC(2026, 0, 5, 0, 0)) => rows.map(([p, v], i) => ({ t: t0 + i * MIN5, p, v }));

test('levelState picks the band and never trusts a stale reading', () => {
  assert.equal(levelState(50, false, 35, 90), 'unknown');
  assert.equal(levelState(undefined, true, 35, 90), 'unknown');
  assert.equal(levelState(10, true, 35, 90), 'critical');
  assert.equal(levelState(35, true, 35, 90), 'low');
  assert.equal(levelState(60, true, 35, 90), 'normal');
  assert.equal(levelState(90, true, 35, 90), 'full');
});

test('wifiQuality maps signal strength to bars', () => {
  assert.equal(wifiQuality(-50).bars, 4);
  assert.equal(wifiQuality(-70).bars, 2);
  assert.equal(wifiQuality(-95).bars, 0);
  assert.equal(wifiQuality(undefined).label, 'Unknown');
});

test('eventTone and formatAgo', () => {
  assert.equal(eventTone('FAULT_RAISED'), 'bad');
  assert.equal(eventTone('FILL_COMPLETE'), 'ok');
  assert.equal(eventTone('FILL_START'), 'info');
  assert.equal(eventTone('BOOT'), 'muted');
  assert.equal(formatAgo(4000), 'just now');
  assert.equal(formatAgo(5 * 60_000), '5 min ago');
  assert.equal(formatAgo(3 * 3_600_000), '3 h ago');
});

test('fillsFrom reads each valve-open period and marks one still running', () => {
  const fills = fillsFrom(series([[40, 0], [35, 1], [60, 1], [90, 0], [89, 0], [88, 1], [92, 1]]));
  assert.equal(fills.length, 2);
  assert.deepEqual([fills[0].from, fills[0].to, fills[0].running], [35, 90, false]);
  assert.equal(fills[0].end - fills[0].start, 2 * MIN5);
  assert.equal(fills[1].running, true);
  assert.deepEqual(fillsFrom([]), []);
});

test('usageByDay counts falls with the valve closed and cancels jitter', () => {
  // 80 -> 79.5 -> 80 -> 78 closed (net 2), then a fill that must not count.
  const days = usageByDay(series([[80, 0], [79.5, 0], [80, 0], [78, 0], [78, 1], [90, 1], [90, 0], [89, 0]]), 0);
  assert.equal(days.length, 1);
  assert.equal(days[0].percent, 3);
  assert.equal(days[0].dayStart, Date.UTC(2026, 0, 5));
  // A level that only rises with the valve closed is not negative use.
  assert.equal(usageByDay(series([[50, 0], [52, 0]]), 0)[0].percent, 0);
});

test('usageByDay splits days at the unit offset', () => {
  const t0 = Date.UTC(2026, 0, 5, 18, 20); // 23:50 at UTC+5:30
  const days = usageByDay(series([[80, 0], [79, 0], [78, 0], [77, 0]], t0), 330);
  assert.deepEqual(days.map((d) => d.percent), [1, 2]);
});

test('drainRate needs an hour of closed-valve samples', () => {
  assert.equal(drainRate(series([[80, 0], [79, 0]])), null);
  const hour = series(Array.from({ length: 13 }, (_, i) => [80 - i * 0.5, 0] as [number, 0]));
  assert.equal(drainRate(hour), 6);
  assert.equal(drainRate(series(Array.from({ length: 13 }, () => [80, 0] as [number, 0]))), null);
});

test('peakHour finds the hour with the largest fall', () => {
  const rows: [number, 0 | 1][] = [];
  let p = 90;
  for (let i = 0; i < 36; i++) { rows.push([p, 0]); p -= i >= 12 && i < 24 ? 1 : 0.1; }
  const peak = peakHour(series(rows), 0);
  assert.equal(peak?.hour, 1);
  assert.equal(peakHour(series([[50, 0], [50, 0]]), 0), null);
});

const linkUp = { online: true, connected: true, loading: false };
const linkSilent = { online: false, connected: true, loading: false };

test('systemState is red only for no connection, a silent unit or a fault', () => {
  const now = 1_000_000;
  const ok: DeviceStatus = { ...baseStatus, updatedAt: now - 2000 };
  assert.equal(systemState(ok, linkUp, now).kind, 'ok');
  assert.equal(systemState(ok, linkUp, now).tone, 'ok');
  const silent = systemState({ ...ok, updatedAt: now - 600_000 }, linkSilent, now);
  assert.deepEqual([silent.kind, silent.tone, silent.label], ['offline', 'bad', 'Offline']);
  assert.match(silent.detail, /Last report 10 min ago/);
  const fault = systemState({ ...ok, faults: ['SENSOR_FAULT', 'FILL_TIMEOUT'] }, linkUp, now);
  assert.deepEqual([fault.kind, fault.tone, fault.label], ['fault', 'bad', '2 faults']);
  assert.equal(fault.title, 'Sensor fault and 1 more');
  assert.equal(systemState(ok, { online: false, connected: false, loading: false }, now).kind, 'noCloud');
  assert.equal(systemState(null, { online: false, connected: false, loading: true }, now).tone, 'muted');
  assert.equal(systemState(null, linkSilent, now).tone, 'bad');
});

test('systemState: asleep is expected, warnings are amber', () => {
  const now = 1_000_000_000;
  const asleep: DeviceStatus = { ...baseStatus, updatedAt: now - 300_000, power: { sleepMinutes: 15, sleepUntil: (now + 600_000) / 1000 } };
  assert.deepEqual([systemState(asleep, linkSilent, now).kind, systemState(asleep, linkSilent, now).tone], ['asleep', 'info']);
  const warned = systemState({ ...baseStatus, updatedAt: now, warnings: ['AUTO_FILL_PAUSED'] }, linkUp, now);
  assert.deepEqual([warned.kind, warned.tone], ['attention', 'warn']);
  assert.equal(systemState({ ...baseStatus, updatedAt: now, armed: false }, linkUp, now).title, 'Disarmed: acknowledge to arm');
});

test('systemChecks hides what only the unit knows while it is silent', () => {
  const now = 1_000_000;
  const live = systemChecks({ ...baseStatus, updatedAt: now - 1000 }, linkUp, now);
  assert.equal(live.find((r) => r.key === 'unit')?.tone, 'ok');
  assert.equal(live.find((r) => r.key === 'faults')?.value, 'None');
  const silent = systemChecks({ ...baseStatus, updatedAt: now - 90_000 }, linkSilent, now);
  assert.equal(silent.find((r) => r.key === 'unit')?.tone, 'bad');
  assert.equal(silent.find((r) => r.key === 'valve')?.value, 'Unknown while silent');
  assert.equal(systemChecks(null, linkSilent, now).length, 2);
});

test('describeCommand names the request and never the PIN', () => {
  assert.deepEqual(describeCommand({ type: 'setMode', mode: 'MANUAL' }), { label: 'Change mode', detail: 'To Manual' });
  const saved = describeCommand({ type: 'setConfig', config: { startFillPercent: 40 }, pin: '4211' } as never);
  assert.equal(saved.detail, 'startFillPercent = 40');
  assert.ok(!JSON.stringify(saved).includes('4211'));
  assert.equal(describeCommand({ type: 'valveOn' }).label, 'Turn the valve on');
  assert.match(describeEvent('FILL_COMPLETE'), /stop point/);
  assert.equal(describeEvent('SOMETHING_NEW'), '');
});

test('parseActions drops malformed entries', () => {
  const good = { id: 'a1', at: 5, label: 'Turn the valve on', ok: true, tookMs: 700 };
  assert.deepEqual(parseActions(JSON.stringify([good, { id: 3 }, null])), [good]);
  assert.deepEqual(parseActions('not json'), []);
  assert.deepEqual(parseActions(null), []);
});
