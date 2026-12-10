// Activity: what needs attention now, the unit's own event log, and the
// maintenance logbook.
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useEvents, type Live } from '../data';
import { eventGroup, eventTone, formatAgo, humanize, type DeviceEvent, type EventGroup } from '../logic';
import { Card, Empty, Muted, Notice, Page, radius, Segmented, space, toneColor, toneWash, TOUCH, type, useTheme } from '../ui';
import { Logbook } from './Logbook';

const FILTERS: { value: 'all' | EventGroup; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'alerts', label: 'Alerts' },
  { value: 'fills', label: 'Filling' },
  { value: 'system', label: 'System' },
];

const eventMs = (e: DeviceEvent) => e.at ?? (e.ts ? e.ts * 1000 : 0);

function Events({ deviceId, live }: { deviceId: string; live: Live }) {
  const t = useTheme();
  const events = useEvents(deviceId);
  const [filter, setFilter] = useState<'all' | EventGroup>('all');
  const { status, online, serverNow } = live;
  const faults = online ? (status?.faults ?? []) : [];
  const warnings = online ? (status?.warnings ?? []) : [];
  const shown = events.filter((e) => filter === 'all' || eventGroup(e.event) === filter);

  return (
    <Page>
      <Card title="Now">
        {!status ? (
          <Muted>Waiting for the unit to report.</Muted>
        ) : !online ? (
          <Notice tone="muted" text={`The unit is not reporting${status.updatedAt ? `: last report ${formatAgo(serverNow - status.updatedAt)}` : ''}. Alerts cannot be shown until it reports again.`} />
        ) : faults.length || warnings.length ? (
          <>
            {faults.map((f) => (
              <Notice key={f} tone="bad" text={humanize(f)} />
            ))}
            {warnings.map((w) => (
              <Notice key={w} tone="warn" text={humanize(w)} />
            ))}
          </>
        ) : (
          <Notice tone="ok" text="No faults or warnings" />
        )}
      </Card>

      <Card title="Event log">
        <View accessibilityRole="radiogroup" accessibilityLabel="Show" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {FILTERS.map((f) => {
            const on = f.value === filter;
            return (
              <Pressable
                key={f.value}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                onPress={() => setFilter(f.value)}
                style={{ minHeight: TOUCH, minWidth: TOUCH, paddingHorizontal: space.lg, justifyContent: 'center', alignItems: 'center', borderRadius: radius.pill, backgroundColor: on ? t.accent : t.sunken }}
              >
                <Text style={[type.label, { color: on ? t.onAccent : t.ink }]}>{f.label}</Text>
              </Pressable>
            );
          })}
        </View>
        {shown.length ? (
          shown.map((e) => {
            const tone = eventTone(e.event);
            const ms = eventMs(e);
            return (
              <View key={e.id} style={{ flexDirection: 'row', gap: space.md, borderTopWidth: 1, borderTopColor: t.line, paddingTop: space.md }}>
                <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: toneWash(t, tone), alignItems: 'center', justifyContent: 'center' }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: toneColor(t, tone) }} />
                </View>
                <View style={{ flex: 1, gap: 1 }}>
                  <Text style={[type.label, { color: t.ink, fontSize: 14 }]}>{humanize(e.event)}</Text>
                  {e.detail && e.detail !== 'NONE' ? <Muted>{humanize(e.detail)}</Muted> : null}
                  <Muted>
                    {ms
                      ? `${new Date(ms).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · ${formatAgo(serverNow - ms)}`
                      : `${e.uptimeS ?? 0} s after power-up (no clock time)`}
                  </Muted>
                </View>
              </View>
            );
          })
        ) : (
          <Empty
            icon="activity"
            title={events.length ? 'Nothing of this kind' : 'No events yet'}
            text={events.length ? 'The latest 60 events hold none of this kind.' : 'The unit writes an entry when it starts, fills, changes mode or raises a fault.'}
          />
        )}
        {events.length ? <Muted>The latest 60 events, as recorded by the unit.</Muted> : null}
      </Card>
    </Page>
  );
}

export function Activity({ deviceId, live }: { deviceId: string; live: Live }) {
  const [view, setView] = useState<'events' | 'logbook'>('events');
  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: space.lg, paddingTop: space.sm, width: '100%', maxWidth: 760, alignSelf: 'center' }}>
        <Segmented
          label="View"
          value={view}
          onChange={setView}
          options={[
            { value: 'events', label: 'Alerts and events' },
            { value: 'logbook', label: 'Maintenance' },
          ]}
        />
      </View>
      {view === 'events' ? <Events deviceId={deviceId} live={live} /> : <Logbook deviceId={deviceId} />}
    </View>
  );
}
