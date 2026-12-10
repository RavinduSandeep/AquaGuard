// Settings: the device and its connection, the unit's configuration, and the
// app itself. Everyday values come first; technical ones sit under Advanced.
import { signOut } from 'firebase/auth';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { type Live } from '../data';
import { fb } from '../firebase';
import { buildPatch, draftFromConfig, formatAgo, formatDuration, isSleeping, SETTINGS, wifiQuality, type Draft } from '../logic';
import { useSettingsSave } from '../pin';
import { Button, Card, Chip, Field, Muted, Notice, Page, Row, Segmented, SignalBars, Skeleton, space, ToggleRow, type, useTheme } from '../ui';
import { APP_VERSION, DATA_SCHEMA } from '../version';

export type SettingsView = 'device' | 'unit' | 'about';
export type Account = { email: string | null; unitCount: number; onOpenUnits: () => void; onExitDemo?: () => void };

const EVERYDAY = ['Tank', 'Filling thresholds'];

function Device({ deviceId, live, account }: { deviceId: string; live: Live; account: Account }) {
  const t = useTheme();
  const { status: s, online, connected, serverNow } = live;
  const wifi = wifiQuality(s?.wifi?.connected ? s.wifi.rssi : undefined);
  const asleep = isSleeping(s, serverNow);
  return (
    <Page>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <View style={{ flex: 1, gap: 2 }}>
            {s ? <Text style={[type.title, { color: t.ink }]}>{s.tankName}</Text> : <Skeleton height={24} width="60%" />}
            <Muted>{deviceId}</Muted>
          </View>
          <Chip tone={online ? 'ok' : asleep ? 'info' : 'warn'} label={online ? 'Online' : asleep ? 'Asleep' : live.loading ? 'Connecting' : 'Offline'} />
        </View>
        <Row label="Last report" value={s?.updatedAt ? formatAgo(serverNow - s.updatedAt) : 'Never'} tone={online ? undefined : 'warn'} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, paddingVertical: 10, borderTopWidth: 1, borderTopColor: t.line }}>
          <Text style={[type.small, { color: t.ink2 }]}>Unit Wi-Fi signal</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            {online && s?.wifi?.connected ? <SignalBars bars={wifi.bars} color={t.ink} dim={t.line} /> : null}
            <Text style={[type.label, { color: t.ink }]}>{online && s?.wifi?.connected ? `${wifi.label} (${s.wifi.rssi} dBm)` : 'Unknown'}</Text>
          </View>
        </View>
        <Row label="This phone to the cloud" value={connected ? 'Connected' : 'Not connected'} tone={connected ? 'ok' : 'warn'} />
        <Row label="Firmware" value={s?.fw ?? 'Unknown'} />
        <Row label="Remote control" value={s ? (s.remoteControl ? 'Allowed by the unit' : 'Switched off at the unit') : 'Unknown'} />
        {s?.power ? <Row label="Power saving" value={`Sleeps ${s.power.sleepMinutes} min between reports`} /> : null}
      </Card>

      {s && !online && !asleep ? (
        <Card title="The unit is not reporting">
          {!connected ? (
            <Notice tone="warn" text="This phone has no connection to the cloud. Check the phone's internet first." />
          ) : null}
          <Muted>1. Check that the unit has power: its display or status light should be on.</Muted>
          <Muted>2. Check the Wi-Fi router the unit uses, and that the internet is working at the tank.</Muted>
          <Muted>3. Open the unit's own page on the local network to see what it reports there.</Muted>
          <Muted>Filling and overflow protection do not need the internet: the unit keeps working on its own, and the float switch cuts the valve power by itself.</Muted>
        </Card>
      ) : null}

      <Card title="Diagnostics">
        <Row label="Distance to water" value={online && s?.level?.distanceCm !== undefined ? `${Math.round(s.level.distanceCm * 10) / 10} cm` : 'Unknown'} />
        <Row label="Reading age at the unit" value={online && s?.level?.ageMs !== undefined ? `${(s.level.ageMs / 1000).toFixed(1)} s` : 'No trusted reading'} tone={online && s?.level?.valid ? undefined : 'warn'} />
        <Row label="Running for" value={s ? formatDuration(s.uptimeS) : 'Unknown'} />
        <Row label="Fills since power-up" value={s ? String(s.valve.fillCount) : 'Unknown'} />
        <Row label="Commissioned" value={s ? (s.commissioned ? 'Yes' : 'No') : 'Unknown'} tone={s && !s.commissioned ? 'warn' : undefined} />
        {s?.simulated ? <Notice tone="warn" text="Bench-test firmware: the level and inputs are simulated and the valve output is disabled" /> : null}
      </Card>

      <Card title="Account">
        <Row label="Signed in as" value={account.email ?? ''} />
        {account.onExitDemo ? (
          <Button label="Exit demo" onPress={account.onExitDemo} />
        ) : (
          <>
            <Row label="Units saved on this phone" value={String(account.unitCount)} />
            <Button icon="swap" label="Switch or add a unit" onPress={account.onOpenUnits} />
            <Button label="Sign out" onPress={() => signOut(fb().auth)} />
          </>
        )}
      </Card>
    </Page>
  );
}

function UnitSettings({ deviceId, live }: { deviceId: string; live: Live }) {
  const { config, status, online } = live;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [revision, setRevision] = useState<unknown>(null);
  const [advanced, setAdvanced] = useState(false);
  const saver = useSettingsSave(deviceId);
  const { busy, result } = saver;

  // Load the form from the unit, and reload whenever the unit reports a change.
  useEffect(() => {
    if (config && config.revision !== revision) {
      setDraft(draftFromConfig(config));
      setRevision(config.revision);
    }
  }, [config, revision]);

  if (!config || !draft) {
    return (
      <Page>
        <Card title="Tank">
          <Skeleton height={48} />
          <Skeleton height={48} />
        </Card>
        <Muted>Waiting for the unit to report its settings.</Muted>
      </Page>
    );
  }

  const built = buildPatch(config, draft);
  const changed = built.patch ? Object.keys(built.patch).length : 0;
  const remote = status?.remoteControl ?? false;
  const groups = SETTINGS.filter((g) => advanced || EVERYDAY.includes(g.title));

  return (
    <Page keyboard>
      {!online ? <Notice tone="muted" text="Unit offline: settings cannot be saved now" /> : null}
      {online && !remote ? <Notice tone="warn" text="Remote control is switched off at the unit, so settings are read-only here." /> : null}

      {groups.map((group) => (
        <Card key={group.title} title={group.title}>
          {group.fields.map((f) => {
            const editable = !f.localOnly && remote && online;
            if (f.kind === 'boolean') {
              return <ToggleRow key={f.key} label={f.label} value={Boolean(draft[f.key])} disabled={!editable} onChange={(v) => setDraft({ ...draft, [f.key]: v })} />;
            }
            return (
              <Field
                key={f.key}
                label={f.label}
                unit={f.unit}
                value={String(draft[f.key] ?? '')}
                editable={editable}
                keyboardType={f.kind === 'text' ? 'default' : 'decimal-pad'}
                onChangeText={(v) => setDraft({ ...draft, [f.key]: v })}
              />
            );
          })}
          {group.fields.some((f) => f.localOnly) ? (
            <Muted>Calibration and commissioning are done on site from the unit's own dashboard, with the service valve isolated.</Muted>
          ) : null}
        </Card>
      ))}

      <Button
        kind="ghost"
        label={advanced ? 'Hide advanced settings' : 'Show advanced settings (fill supervision, indication, calibration)'}
        onPress={() => setAdvanced(!advanced)}
      />

      {built.error ? <Notice tone="warn" text={built.error} /> : null}
      {result ? <Notice tone={result.ok ? 'ok' : 'bad'} text={result.text} /> : null}
      {saver.prompt}
      <Button
        kind="primary"
        label={changed ? `Save ${changed} change${changed === 1 ? '' : 's'} to the unit` : 'No changes'}
        busy={busy}
        disabled={!changed || !online || !remote}
        onPress={() => built.patch && saver.request(built.patch)}
      />
      <Button label="Discard changes" disabled={(!changed && !built.error) || busy} onPress={() => setDraft(draftFromConfig(config))} />
      <Muted>Saving asks for the settings PIN. The unit checks every value again and closes the valve while settings change. A fill in progress is ended. Filling times are under Automation.</Muted>
    </Page>
  );
}

function About({ live }: { live: Live }) {
  const s = live.status;
  const mismatch = s && s.schema !== DATA_SCHEMA;
  return (
    <Page>
      {mismatch ? <Notice tone="warn" text={`The unit uses data schema ${s.schema}, this app expects ${DATA_SCHEMA}. Update the older one.`} /> : null}
      <Card title="Versions">
        <Row label="App" value={APP_VERSION} />
        <Row label="Unit firmware" value={s?.fw ?? 'Unknown'} />
        <Row label="Data schema (app / unit)" value={`${DATA_SCHEMA} / ${s?.schema ?? '?'}`} tone={mismatch ? 'warn' : undefined} />
      </Card>
      <Card title="Safety">
        <Muted>
          This app is a remote view and convenience control. Protection against overfilling is done by the unit itself: the float loop and emergency stop cut valve power through relay K1 without any software, and the unit keeps filling safely with no internet. Keep the independent mechanical float valve and a clear overflow path in place.
        </Muted>
        <Muted>The valve state shown anywhere in this app is the unit's command. Without a flow sensor it cannot prove that water is flowing or has stopped.</Muted>
      </Card>
    </Page>
  );
}

export function Settings({ deviceId, live, account, view, onView }: { deviceId: string; live: Live; account: Account; view: SettingsView; onView: (v: SettingsView) => void }) {
  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: space.lg, paddingTop: space.sm, width: '100%', maxWidth: 760, alignSelf: 'center' }}>
        <Segmented
          label="Section"
          value={view}
          onChange={onView}
          options={[
            { value: 'device', label: 'Device' },
            { value: 'unit', label: 'Unit settings' },
            { value: 'about', label: 'About' },
          ]}
        />
      </View>
      {view === 'device' ? <Device deviceId={deviceId} live={live} account={account} /> : view === 'unit' ? <UnitSettings deviceId={deviceId} live={live} /> : <About live={live} />}
    </View>
  );
}
