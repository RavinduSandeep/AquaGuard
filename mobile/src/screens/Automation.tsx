// Automation: how the unit fills by itself, when it may, and the manual
// requests. Nothing here changes the unit's rules without a save or a request
// that the unit itself accepts.
import { useState } from 'react';
import { Text, View } from 'react-native';

import { useCommand } from '../command';
import { type Live } from '../data';
import { formatDuration, humanize, levelIsCurrent } from '../logic';
import { Button, Card, Muted, Notice, Page, radius, Row, Segmented, Sheet, Skeleton, space, TextLink, type, useLayout, useTheme } from '../ui';
import { FillingTimes } from './Schedule';

const MODE_HELP = {
  AUTO: 'Auto: the unit opens the valve at the start level and closes it at the stop level.',
  MANUAL: 'Manual: the unit does not fill by itself. The valve only opens when you ask, for a limited time.',
  MAINTENANCE: 'Maintenance: automatic filling is suspended for a limited time, then the unit returns to the mode it was in.',
} as const;

/** The fill rule as a picture: a level bar with the points that matter on it. */
function RuleBar({ live }: { live: Live }) {
  const t = useTheme();
  const cfg = live.config;
  if (!cfg) return <Skeleton height={64} />;
  const start = Number(cfg.startFillPercent);
  const stop = Number(cfg.stopFillPercent);
  const high = Number(cfg.highHighPercent);
  const current = levelIsCurrent(live.status, live.online);
  const level = live.status?.level?.percent;
  const mark = (value: number, label: string, color: string, below?: boolean) => (
    <View key={label} style={{ position: 'absolute', left: `${value}%`, marginLeft: -40, top: below ? 32 : 0, width: 80, alignItems: 'center', gap: 2 }}>
      {below ? <View style={{ width: 2, height: 7, backgroundColor: color }} /> : null}
      <Text style={[type.eyebrow, { color, fontSize: 10, letterSpacing: 0.3 }]}>{`${label} ${Math.round(value)}%`}</Text>
      {below ? null : <View style={{ width: 2, height: 7, backgroundColor: color }} />}
    </View>
  );
  return (
    <View style={{ gap: space.sm }}>
      <View accessible accessibilityRole="image" accessibilityLabel={`Fills from ${start} percent up to ${stop} percent. Backstop at ${high} percent.`} style={{ height: 56, marginHorizontal: space.xxl }}>
        <View style={{ position: 'absolute', left: 0, right: 0, top: 23, height: 9, borderRadius: radius.pill, backgroundColor: t.sunken }} />
        <View style={{ position: 'absolute', left: `${start}%`, width: `${Math.max(0, stop - start)}%`, top: 23, height: 9, borderRadius: radius.pill, backgroundColor: t.water }} />
        {mark(start, 'Start', t.ink2)}
        {mark(stop, 'Stop', t.ink2)}
        {current && level !== undefined ? mark(level, 'Now', t.accent, true) : null}
      </View>
      <Muted>
        {`When the level falls to ${start}% the unit opens the valve, and closes it at ${stop}%. If the level ever reaches ${high}% the unit stops and raises a fault. A separate float switch cuts the valve power with no software at all.`}
      </Muted>
    </View>
  );
}

export function Automation({ deviceId, live, onOpenSettings }: { deviceId: string; live: Live; onOpenSettings: () => void }) {
  const t = useTheme();
  const { wide } = useLayout();
  const { status, config, online } = live;
  const { busy, run } = useCommand(deviceId);
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (!status) {
    return (
      <Page>
        <Card title="Mode">
          <Skeleton height={44} />
          <Skeleton height={18} width="70%" />
        </Card>
        <Card title="Fill rule">
          <Skeleton height={64} />
        </Card>
      </Page>
    );
  }

  const remote = status.remoteControl;
  const locked = !online || !remote || busy !== null;
  const blocker = status.valve.openBlocker;
  const num = (key: string) => (config && config[key] !== undefined ? Number(config[key]) : undefined);

  const mode = (
    <Card title="Mode">
      <Segmented
        label="Operating mode"
        value={status.mode}
        disabled={locked}
        onChange={(m) => run(m, { type: 'setMode', mode: m }, `The unit accepted: ${m.toLowerCase()} mode`)}
        options={(['AUTO', 'MANUAL', 'MAINTENANCE'] as const).map((m) => ({ value: m, label: m.charAt(0) + m.slice(1).toLowerCase(), busy: busy === m }))}
      />
      <Muted>{MODE_HELP[status.mode]}</Muted>
      {status.valve.pauseRemainingS ? <Notice tone="warn" text={`Automatic filling is paused for ${formatDuration(status.valve.pauseRemainingS)} after Valve off`} /> : null}
    </Card>
  );

  const rule = (
    <Card title="Fill rule" action={<TextLink label="Change levels" onPress={onOpenSettings} />}>
      <RuleBar live={live} />
    </Card>
  );

  const safety = (
    <Card title="Always on, in every mode">
      {num('maximumFillMinutes') !== undefined ? <Row label="A fill is stopped after" value={`${num('maximumFillMinutes')} min`} /> : null}
      {num('noProgressStopMinutes') !== undefined ? <Row label="Stopped if the level does not rise for" value={`${num('noProgressStopMinutes')} min`} /> : null}
      {num('manualOpenMinutes') !== undefined ? <Row label="A manual open lasts at most" value={`${num('manualOpenMinutes')} min`} /> : null}
      <Row label="High-level float switch" value={!online ? 'Unknown' : status.inputs.floatHealthy ? 'Healthy' : 'HIGH LEVEL or loop open'} tone={!online ? undefined : status.inputs.floatHealthy ? 'ok' : 'bad'} />
      <Row label="Emergency stop" value={!online ? 'Unknown' : status.inputs.estopHealthy ? 'Healthy' : 'PRESSED or wire open'} tone={!online ? undefined : status.inputs.estopHealthy ? 'ok' : 'bad'} />
      <Muted>A missing or stale sensor reading closes the valve; it is never treated as an empty tank. These limits are changed in Settings and need the settings PIN.</Muted>
    </Card>
  );

  const manual = (
    <Card title="Manual control">
      <Row label="Valve (commanded)" value={!online ? 'Unknown' : status.valve.commanded ? `Open for ${formatDuration(status.valve.fillRuntimeS)}` : 'Closed'} tone={online && status.valve.commanded ? 'info' : undefined} />
      {status.valve.manualRemainingS ? <Row label="Closes by itself in" value={formatDuration(status.valve.manualRemainingS)} /> : null}
      {online ? <Row label="Opening would be blocked by" value={status.mode === 'AUTO' ? humanize('WRONG_MODE') : humanize(blocker)} /> : null}
      <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
        <Button label="Open valve…" disabled={locked || status.mode === 'AUTO'} onPress={() => setConfirmOpen(true)} style={{ flexGrow: 1, flexBasis: 130 }} />
        <Button
          kind="danger"
          label="Close valve now"
          busy={busy === 'close'}
          disabled={!online || (busy !== null && busy !== 'close')}
          onPress={() => run('close', { type: 'close' }, 'The unit accepted: valve closed, mode is now Manual')}
          style={{ flexGrow: 1, flexBasis: 130 }}
        />
      </View>
      <Muted>
        Close is always accepted, and in Auto it also switches to Manual so the unit does not reopen by itself. It is not the emergency stop: for an emergency use the red button on the unit.
      </Muted>
      <Sheet visible={confirmOpen} title="Open the valve?" onClose={() => setConfirmOpen(false)}>
        <Muted>The valve opens for a limited time. The float, emergency stop, sensor checks, stop level and time limit all stay active, and the unit may refuse.</Muted>
        <Muted>Do not open the valve when nobody can check the tank.</Muted>
        <Button
          kind="primary"
          label="Open the valve"
          busy={busy === 'open'}
          disabled={locked && busy !== 'open'}
          onPress={async () => {
            await run('open', { type: 'open' }, 'The unit accepted: valve open, time limited');
            setConfirmOpen(false);
          }}
        />
        <Button label="Cancel" disabled={busy !== null} onPress={() => setConfirmOpen(false)} />
      </Sheet>
    </Card>
  );

  const alarms = (
    <Card title="Alarms">
      <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
        <Button label="Acknowledge and arm" kind="primary" busy={busy === 'ack'} disabled={locked} onPress={() => run('ack', { type: 'ack' }, 'The unit accepted the acknowledgement')} style={{ flexGrow: 1, flexBasis: 130 }} />
        <Button label="Mute buzzer" busy={busy === 'mute'} disabled={!online || busy !== null} onPress={() => run('mute', { type: 'mute' }, 'Buzzer muted')} style={{ flexGrow: 1, flexBasis: 130 }} />
      </View>
      <Muted>Acknowledge only clears faults whose cause is gone, and arms the unit when every check is healthy. An emergency stop can only be acknowledged at the unit. Muting never clears a fault.</Muted>
    </Card>
  );

  const notices = (
    <>
      {!online ? <Notice tone="muted" text="Unit offline: requests cannot reach it, so the controls are switched off" /> : null}
      {online && !remote ? <Notice tone="warn" text="Remote control is switched off at the unit. Only Close and Mute work from here." /> : null}
    </>
  );

  if (wide) {
    return (
      <Page maxWidth={1180} keyboard>
        {notices}
        <View style={{ flexDirection: 'row', gap: space.lg, alignItems: 'flex-start' }}>
          <View style={{ flex: 1, gap: space.lg, minWidth: 0 }}>
            {mode}
            {rule}
            {manual}
            {alarms}
            {safety}
          </View>
          <View style={{ flex: 1, gap: space.lg, minWidth: 0 }}>
            <FillingTimes deviceId={deviceId} live={live} />
          </View>
        </View>
      </Page>
    );
  }
  return (
    <Page keyboard>
      {notices}
      {mode}
      {rule}
      <FillingTimes deviceId={deviceId} live={live} />
      {manual}
      {alarms}
      {safety}
      <Text style={[type.small, { color: t.ink2, textAlign: 'center' }]}>The unit keeps following these rules with no internet.</Text>
    </Page>
  );
}
