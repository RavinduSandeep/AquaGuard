// Dashboard: the tank, what the system is doing, and the controls used most.
import { useState } from 'react';
import { Text, View } from 'react-native';

import { useCommand } from '../command';
import { type Live } from '../data';
import {
  DAY_NAMES,
  describeWindow,
  formatAgo,
  formatDuration,
  headline,
  humanize,
  LEVEL_STATE_LABEL,
  levelIsCurrent,
  levelState,
  levelTone,
  scheduleFromConfig,
  systemState,
  unitClock,
  wifiQuality,
  type Tone,
} from '../logic';
import { DeepWater, TankVisual } from '../Tank';
import { Button, Card, Icon, LiveDot, Muted, Notice, Page, radius, Row, Sheet, Skeleton, space, styles, TextLink, ToggleRow, toneOnNavy, type, useLayout, useTheme, type IconName } from '../ui';
import { SystemDiagram } from './SystemDiagram';

type Go = (to: 'Automation' | 'Activity' | 'Settings') => void;

/** The tank card: level, what the unit is doing, and three facts under it. */
function Hero({ live }: { live: Live }) {
  const t = useTheme();
  const { compact } = useLayout();
  const { status, config, online, serverNow, loading } = live;
  const current = levelIsCurrent(status, online);
  const level = status?.level;
  const start = config?.startFillPercent !== undefined ? Number(config.startFillPercent) : undefined;
  const stop = config?.stopFillPercent !== undefined ? Number(config.stopFillPercent) : undefined;
  const schedule = scheduleFromConfig(config);
  // The low mark only means something while the filling times are on.
  const low = schedule?.enabled && schedule.lowLevel > 0 ? schedule.lowLevel : undefined;
  const state = levelState(level?.percent, current, start, stop, low);
  const head = headline(status, online, serverNow);
  const capacity = config?.usableCapacityLitres !== undefined ? Number(config.usableCapacityLitres) : undefined;
  const open = Boolean(status?.valve.commanded);
  const filling = open && online;
  // Red means the same here as in the header: silent unit, no connection, or a fault.
  const alarm = systemState(status, live, serverNow).tone === 'bad';

  const facts: { icon: IconName; label: string; value: string; tone: Tone }[] = status
    ? [
        { icon: 'valve', label: 'Valve', value: !online ? 'Unknown' : open ? 'Open' : 'Closed', tone: !online ? 'muted' : open ? 'info' : 'muted' },
        { icon: 'auto', label: 'Mode', value: `${status.mode.charAt(0)}${status.mode.slice(1).toLowerCase()}`, tone: status.mode === 'AUTO' ? 'ok' : 'warn' },
        { icon: 'shield', label: 'Safety', value: status.armed ? 'Armed' : 'Disarmed', tone: status.armed ? 'ok' : 'warn' },
      ]
    : [];

  return (
    <View style={{ borderRadius: radius.xl, overflow: 'hidden', backgroundColor: t.navy, boxShadow: t.shadow, borderWidth: alarm ? 2 : 0, borderColor: toneOnNavy('bad') }}>
      <DeepWater />
      <View style={{ padding: compact ? space.lg : space.xl, gap: space.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: compact ? space.md : space.xl }}>
          {loading && !status ? (
            <View style={{ width: 174, height: 196, borderRadius: 26, backgroundColor: 'rgba(255,255,255,0.07)' }} />
          ) : (
            <TankVisual percent={level?.percent} current={current} state={state} filling={filling} start={start} stop={stop} low={low} width={compact ? 104 : 128} />
          )}
          <View style={{ flex: 1, gap: space.xs, minWidth: 0 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: toneOnNavy(levelTone(state)) }} />
              <Text style={[type.eyebrow, { color: toneOnNavy(levelTone(state)) }]}>{loading && !status ? 'Connecting' : LEVEL_STATE_LABEL[state]}</Text>
            </View>
            <Text
              style={[type.display, { color: t.onNavy, fontVariant: ['tabular-nums'], fontSize: compact ? 46 : 56, lineHeight: compact ? 50 : 60 }]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {current ? Math.round(level!.percent!) : '--'}
              <Text style={{ fontSize: 24, fontWeight: '600', color: t.onNavy2, letterSpacing: 0 }}>%</Text>
            </Text>
            <Text style={[type.body, { color: t.onNavy }]}>
              {current && level?.litres !== undefined ? `About ${Math.round(level.litres).toLocaleString()} L` : current ? 'Level is current' : 'Current level unknown'}
            </Text>
            {capacity ? <Text style={[type.small, { color: t.onNavy2 }]}>{`of ${capacity.toLocaleString()} L usable`}</Text> : null}
            {!current && level?.percent !== undefined ? (
              <Text style={[type.small, { color: t.onNavy2 }]}>{`Last trusted reading ${Math.round(level.percent)}%`}</Text>
            ) : null}
          </View>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.sm }}>
          <View style={{ paddingTop: 5 }}>
            <LiveDot live={online} color={toneOnNavy(alarm ? 'bad' : online ? head.tone : 'muted')} size={8} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[type.heading, { color: t.onNavy }]}>{loading && !status ? 'Connecting to the unit' : head.text}</Text>
            {status?.updatedAt ? (
              <Text style={[type.small, { color: t.onNavy2 }]}>
                {online ? `Live · updated ${formatAgo(serverNow - status.updatedAt)}` : `Not live · last report ${formatAgo(serverNow - status.updatedAt)}`}
              </Text>
            ) : null}
          </View>
        </View>

        {facts.length ? (
          <View style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: t.navyLine, paddingTop: space.md }}>
            {facts.map((f) => (
              <View key={f.label} style={{ flex: 1, gap: 2 }}>
                <Text style={[type.eyebrow, { color: t.onNavy2 }]}>{f.label}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <Icon name={f.icon} color={toneOnNavy(f.tone)} size={15} />
                  <Text style={[type.label, { color: t.onNavy, fontSize: 14 }]} numberOfLines={1}>
                    {f.value}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

/**
 * Valve on and off and the automatic switch. They leave the filling times as
 * they are. The unit still decides: every interlock, the stop level and the
 * time limit stay active, and the card only ever shows what the unit reports.
 */
function QuickControls({ deviceId, live }: { deviceId: string; live: Live }) {
  const t = useTheme();
  const { status, online } = live;
  const { busy, run } = useCommand(deviceId);
  const [confirm, setConfirm] = useState(false);
  if (!status) {
    return (
      <Card title="Controls">
        <Skeleton height={48} />
        <Skeleton height={44} />
      </Card>
    );
  }

  const open = status.valve.commanded;
  const minutes = status.valve.manualMinutes;
  const paused = status.valve.pauseRemainingS ?? 0;
  const blocker = status.valve.openBlocker;
  const remote = status.remoteControl;
  const auto = status.mode === 'AUTO';
  const valveText = !online
    ? 'Unknown while offline'
    : open
      ? status.valve.manualRemainingS
        ? `Open · closes in ${formatDuration(status.valve.manualRemainingS)}`
        : `Open for ${formatDuration(status.valve.fillRuntimeS)}`
      : 'Closed';

  return (
    <Card title="Controls">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: open && online ? t.infoWash : t.sunken, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="valve" color={open && online ? t.info : t.ink2} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[type.heading, { color: t.ink }]}>{`Valve: ${valveText}`}</Text>
          <Muted>{busy === 'on' || busy === 'off' ? 'Request sent. Waiting for the unit to answer…' : 'Reported by the unit (command only, no flow sensor)'}</Muted>
        </View>
      </View>
      {paused ? <Notice tone="warn" text={`Automatic filling is paused for ${formatDuration(paused)}`} /> : null}
      {!open && blocker !== 'NONE' && online ? <Notice tone="muted" text={`Turning on would be refused: ${humanize(blocker)}`} /> : null}
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Button kind="primary" label="Turn on" disabled={!online || open || busy !== null} onPress={() => setConfirm(true)} style={{ flex: 1 }} />
        <Button
          kind={open ? 'danger' : 'plain'}
          label="Turn off"
          busy={busy === 'off'}
          disabled={!online || (busy !== null && busy !== 'off')}
          onPress={() => run('off', { type: 'valveOff' }, 'The unit accepted: valve off')}
          style={{ flex: 1 }}
        />
      </View>
      <View style={{ borderTopWidth: 1, borderTopColor: t.line, paddingTop: space.sm }}>
        <ToggleRow
          label="Automatic filling"
          help={!online ? 'Unit offline' : !remote ? 'Remote control is switched off at the unit' : auto ? 'The unit fills by itself between the start and stop levels' : `Now in ${status.mode.toLowerCase()} mode: the unit will not fill by itself`}
          value={auto}
          busy={busy === 'mode'}
          disabled={!online || !remote || busy !== null}
          onChange={(v) => run('mode', { type: 'setMode', mode: v ? 'AUTO' : 'MANUAL' }, v ? 'The unit accepted: automatic filling on' : 'The unit accepted: manual mode')}
        />
      </View>

      <Sheet visible={confirm} title="Turn the valve on?" onClose={() => setConfirm(false)}>
        <Muted>
          {`The valve opens now${minutes ? ` and closes by itself after ${minutes} min` : ''} or at the stop level, whichever comes first. The float switch, emergency stop and sensor checks stay active, and the unit may refuse.`}
        </Muted>
        <Muted>Do not open the valve when nobody can check the tank.</Muted>
        <Button
          kind="primary"
          label={minutes ? `Turn on for up to ${minutes} min` : 'Turn the valve on'}
          busy={busy === 'on'}
          disabled={!online}
          onPress={async () => {
            await run('on', { type: 'valveOn' }, 'The unit accepted: valve on');
            setConfirm(false);
          }}
        />
        <Button label="Cancel" disabled={busy !== null} onPress={() => setConfirm(false)} />
      </Sheet>
    </Card>
  );
}

/** Faults and warnings, with the two requests that deal with them. */
function Alerts({ deviceId, live, go }: { deviceId: string; live: Live; go: Go }) {
  const { status, online } = live;
  const { busy, run } = useCommand(deviceId);
  if (!status || !online) return null;
  const faults = status.faults ?? [];
  const warnings = status.warnings ?? [];
  if (!faults.length && !warnings.length && status.armed && !status.simulated) return null;
  const needsAck = faults.length > 0 || !status.armed;
  return (
    <View style={{ gap: space.sm }}>
      {faults.map((f) => (
        <Notice key={f} tone="bad" text={humanize(f)} />
      ))}
      {warnings.map((w) => (
        <Notice key={w} tone="warn" text={humanize(w)} />
      ))}
      {!faults.length && !status.armed ? <Notice tone="warn" text="The unit is disarmed and will not fill until it is armed" /> : null}
      {status.simulated ? <Notice tone="warn" text="Bench-test firmware: the level and inputs are simulated and the valve output is disabled" /> : null}
      {needsAck ? (
        <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
          <Button
            kind="primary"
            label="Acknowledge and arm"
            busy={busy === 'ack'}
            disabled={!status.remoteControl || busy !== null}
            onPress={() => run('ack', { type: 'ack' }, 'The unit accepted the acknowledgement')}
            style={{ flexGrow: 1 }}
          />
          {faults.length && !status.muted ? (
            <Button label="Mute buzzer" busy={busy === 'mute'} disabled={busy !== null} onPress={() => run('mute', { type: 'mute' }, 'Buzzer muted')} style={{ flexGrow: 1 }} />
          ) : null}
          <Button kind="ghost" label="See activity" onPress={() => go('Activity')} />
        </View>
      ) : null}
    </View>
  );
}

function Today({ live, go }: { live: Live; go: Go }) {
  const { status, config, online, serverNow } = live;
  const schedule = scheduleFromConfig(config);
  if (!schedule || !status) return null;
  const clock = unitClock(serverNow, Number(config?.utcOffsetMinutes ?? 330));
  const today = schedule.days[clock.dayOfWeek];
  const start = config?.startFillPercent;
  const stop = config?.stopFillPercent;
  const s = status.schedule;
  return (
    <Card title="Filling plan" action={<TextLink label="Automation" onPress={() => go('Automation')} />}>
      {start !== undefined && stop !== undefined ? <Row label="Fills from / up to" value={`${start}% / ${stop}%`} /> : null}
      {schedule.enabled ? (
        <>
          <Row label={`Today (${DAY_NAMES[clock.dayOfWeek]})`} value={today.on ? describeWindow(today.start, today.end) : 'No filling today'} />
          {s && online ? (
            <Row
              label="Right now"
              value={!s.clockKnown ? 'No clock time: not applied' : s.lowLevelFill ? 'Very low: filling now' : s.waiting ? 'Low: waiting for the next time' : s.open ? 'Inside a filling time' : 'Outside the filling times'}
              tone={!s.clockKnown ? 'warn' : s.lowLevelFill || s.waiting ? 'info' : s.open ? 'ok' : undefined}
            />
          ) : null}
        </>
      ) : (
        <Row label="Filling times" value="Off: fills at any time" />
      )}
    </Card>
  );
}

function Health({ live, go }: { live: Live; go: Go }) {
  const { status, online } = live;
  if (!status) return null;
  const level = status.level;
  const wifi = wifiQuality(status.wifi?.connected ? status.wifi.rssi : undefined);
  const offline = !online;
  const row = (label: string, healthy: boolean, good: string, bad: string) => (
    <Row label={label} value={offline ? 'Unknown' : healthy ? good : bad} tone={offline ? undefined : healthy ? 'ok' : 'bad'} />
  );
  return (
    <Card title="System health" action={<TextLink label="Device" onPress={() => go('Settings')} />}>
      {row('Level sensor', !!level?.valid, level?.ageMs !== undefined ? `Healthy · reading ${(level.ageMs / 1000).toFixed(1)} s old` : 'Healthy', 'No trusted reading')}
      {row('High-level float', status.inputs.floatHealthy, 'Healthy', 'HIGH LEVEL or loop open')}
      {row('Emergency stop', status.inputs.estopHealthy, 'Healthy', 'PRESSED or wire open')}
      {row('Safety relay K1', status.inputs.k1Enabled, 'Energised', 'Dropped out')}
      <Row label="Unit Wi-Fi" value={offline ? 'Unknown' : wifi.label} tone={!offline && wifi.bars <= 1 ? 'warn' : undefined} />
      {status.valve.lastFillS ? <Row label="Last fill took" value={formatDuration(status.valve.lastFillS)} /> : null}
    </Card>
  );
}

export function Dashboard({ deviceId, live, go }: { deviceId: string; live: Live; go: Go }) {
  const t = useTheme();
  const { wide } = useLayout();
  const { status, config, online } = live;
  const [diagram, setDiagram] = useState(false);
  const current = levelIsCurrent(status, online);
  const start = config?.startFillPercent !== undefined ? Number(config.startFillPercent) : undefined;
  const stop = config?.stopFillPercent !== undefined ? Number(config.stopFillPercent) : undefined;
  const schedule = scheduleFromConfig(config);
  const low = schedule?.enabled && schedule.lowLevel > 0 ? schedule.lowLevel : undefined;

  const system = (
    <Card
      title="How it is connected"
      action={wide ? undefined : <TextLink icon={null} label={diagram ? 'Hide' : 'Show'} onPress={() => setDiagram(!diagram)} />}
    >
      {wide || diagram ? (
        <SystemDiagram status={status} online={online} current={current} start={start} stop={stop} low={low} />
      ) : (
        <Muted>Water line, valve, tank, level sensor, float switch and controller as a live picture.</Muted>
      )}
    </Card>
  );

  const offlineNote =
    status && !online ? (
      <Notice tone="muted" text="The unit is not reporting. Its own automatic control and the hardware interlock keep working without internet. Controls here are switched off until it reports again." />
    ) : null;

  if (wide) {
    return (
      <Page maxWidth={1180}>
        <Alerts deviceId={deviceId} live={live} go={go} />
        {offlineNote}
        <View style={{ flexDirection: 'row', gap: space.lg, alignItems: 'flex-start' }}>
          <View style={{ flex: 1.15, gap: space.lg, minWidth: 0 }}>
            <Hero live={live} />
            {system}
          </View>
          <View style={{ flex: 1, gap: space.lg, minWidth: 0 }}>
            <QuickControls deviceId={deviceId} live={live} />
            <Today live={live} go={go} />
            <Health live={live} go={go} />
          </View>
        </View>
      </Page>
    );
  }
  return (
    <Page>
      <Alerts deviceId={deviceId} live={live} go={go} />
      <Hero live={live} />
      {offlineNote}
      <QuickControls deviceId={deviceId} live={live} />
      <Today live={live} go={go} />
      <Health live={live} go={go} />
      {system}
      <View style={[styles.wrap, { justifyContent: 'center' }]}>
        <Muted style={{ color: t.ink2, textAlign: 'center' }}>Overflow protection is in the unit itself, not in this app.</Muted>
      </View>
    </Page>
  );
}
