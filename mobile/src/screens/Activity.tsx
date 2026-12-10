// Activity: how the system is now, then one timeline of everything that
// happened. Two sources are merged by time: the unit's own event log, and the
// requests sent from this phone with the unit's answer to each. Tap any row
// for its details. The maintenance logbook is the second view.
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { clearActions, useActions } from '../actions';
import { useEvents, type Live } from '../data';
import { describeEvent, eventGroup, eventTone, formatAgo, formatDuration, humanize, type ActionEntry, type DeviceEvent, type EventGroup, type Tone } from '../logic';
import { PulseTrace, useSystemState } from '../Status';
import { Card, Empty, Icon, Muted, Page, radius, Row, Segmented, Sheet, space, Stat, TextLink, toneColor, toneWash, TOUCH, type, useTheme, type IconName } from '../ui';
import { Logbook } from './Logbook';

type Filter = 'all' | EventGroup | 'actions';
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'alerts', label: 'Alerts' },
  { value: 'fills', label: 'Filling' },
  { value: 'system', label: 'System' },
  { value: 'actions', label: 'My actions' },
];

type Item =
  | { key: string; ms: number; source: 'unit'; tone: Tone; icon: IconName; title: string; sub: string; event: DeviceEvent }
  | { key: string; ms: number; source: 'phone'; tone: Tone; icon: IconName; title: string; sub: string; action: ActionEntry };

const GROUP_ICON: Record<EventGroup, IconName> = { alerts: 'alert', fills: 'valve', system: 'device' };
const eventMs = (e: DeviceEvent) => e.at ?? (e.ts ? e.ts * 1000 : 0);
const clock = (ms: number) => new Date(ms).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
const fullDate = (ms: number) => new Date(ms).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
const dayStart = (ms: number) => new Date(ms).setHours(0, 0, 0, 0);

function dayLabel(ms: number, now: number): string {
  if (!ms) return 'No clock time';
  const days = Math.round((dayStart(now) - dayStart(ms)) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return new Date(ms).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
}

function fromEvent(e: DeviceEvent): Item {
  const detail = e.detail && e.detail !== 'NONE' ? humanize(e.detail) : '';
  return { key: `e${e.id}`, ms: eventMs(e), source: 'unit', tone: eventTone(e.event), icon: GROUP_ICON[eventGroup(e.event)], title: humanize(e.event), sub: detail, event: e };
}
function fromAction(a: ActionEntry): Item {
  return {
    key: a.id,
    ms: a.at,
    source: 'phone',
    tone: a.ok ? 'ok' : 'bad',
    icon: 'swap',
    title: a.label,
    sub: a.ok ? 'Accepted by the unit' : `Refused: ${humanize(a.reason)}`,
    action: a,
  };
}

/** The whole story of one row. */
function Details({ item, now, onClose }: { item: Item; now: number; onClose: () => void }) {
  const t = useTheme();
  const help = item.source === 'unit' ? describeEvent(item.event.event) : '';
  return (
    <Sheet visible title={item.source === 'unit' ? 'Event' : 'Request from this phone'} onClose={onClose}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.lg, backgroundColor: toneWash(t, item.tone) }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.card, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={item.icon} color={toneColor(t, item.tone)} size={20} />
        </View>
        <View style={{ flex: 1, gap: 1 }}>
          <Text style={[type.heading, { color: t.ink }]}>{item.title}</Text>
          {item.sub ? <Text style={[type.small, { color: item.tone === 'muted' ? t.ink2 : toneColor(t, item.tone) }]}>{item.sub}</Text> : null}
        </View>
      </View>
      {help ? <Text style={[type.body, { color: t.ink }]}>{help}</Text> : null}

      {item.source === 'unit' ? (
        <View>
          <Row label="When" value={item.ms ? fullDate(item.ms) : 'The unit had no clock time'} />
          {item.ms ? <Row label="How long ago" value={formatAgo(now - item.ms)} /> : null}
          {item.event.uptimeS !== undefined ? <Row label="Unit running for" value={formatDuration(item.event.uptimeS)} /> : null}
          {item.sub ? <Row label="Detail" value={item.sub} /> : null}
          <Row label="Recorded by" value="The unit" />
          <Row label="Event code" value={item.event.event} />
          {item.event.detail && item.event.detail !== 'NONE' ? <Row label="Detail code" value={item.event.detail} /> : null}
          {item.event.arg !== undefined ? <Row label="Value" value={String(item.event.arg)} /> : null}
        </View>
      ) : (
        <View>
          <Row label="Sent" value={fullDate(item.ms)} />
          <Row label="How long ago" value={formatAgo(now - item.ms)} />
          <Row label="Unit's answer" value={item.action.ok ? 'Accepted' : 'Refused'} tone={item.action.ok ? 'ok' : 'bad'} />
          {item.action.reason ? <Row label="Reason" value={humanize(item.action.reason)} /> : null}
          <Row label="Answer took" value={`${(item.action.tookMs / 1000).toFixed(1)} s`} />
          <Row label="Sent from" value="This phone" />
        </View>
      )}
      {item.source === 'phone' && item.action.detail ? <Muted>{item.action.detail}</Muted> : null}
      {item.source === 'phone' ? (
        <Muted>"Accepted" means the unit took the request. What it then did appears in the timeline as its own event.</Muted>
      ) : null}
    </Sheet>
  );
}

function Events({ deviceId, live, onOpenStatus }: { deviceId: string; live: Live; onOpenStatus: () => void }) {
  const t = useTheme();
  const events = useEvents(deviceId);
  const actions = useActions(deviceId);
  const system = useSystemState(live);
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState<Item | null>(null);
  const [width, setWidth] = useState(0);
  const now = live.serverNow;

  const all = [...events.map(fromEvent), ...actions.map(fromAction)].sort((a, b) => b.ms - a.ms);
  const shown = all.filter((i) => filter === 'all' || (i.source === 'phone' ? filter === 'actions' : eventGroup(i.event.event) === filter));
  const today = dayStart(now);
  const todays = all.filter((i) => i.ms >= today);
  const count = (f: (i: Item) => boolean) => String(todays.filter(f).length);
  const solid = system.tone === 'bad';
  const fg = solid ? t.onAlarm : system.tone === 'muted' ? t.ink : toneColor(t, system.tone);

  let lastDay = '';
  return (
    <Page>
      {/* While the status is red the strip above every screen already says so. */}
      {solid ? null : (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${system.title}. ${system.detail} Open system status`}
        onPress={onOpenStatus}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={({ pressed }) => ({ borderRadius: radius.lg, overflow: 'hidden', backgroundColor: solid ? t.alarm : t.card, boxShadow: t.shadow, opacity: pressed ? 0.9 : 1 })}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, paddingBottom: space.sm }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[type.eyebrow, { color: fg }]}>{`Now · ${system.label}`}</Text>
            <Text style={[type.heading, { color: solid ? t.onAlarm : t.ink }]}>{system.title}</Text>
            <Text style={[type.small, { color: solid ? t.onAlarm : t.ink2 }]}>{system.detail}</Text>
          </View>
          <Icon name="chevron" color={solid ? t.onAlarm : t.ink2} size={18} />
        </View>
        {width ? <PulseTrace kind={system.kind} color={fg} width={width} height={22} /> : <View style={{ height: 22 }} />}
        <View style={{ height: space.sm }} />
      </Pressable>
      )}

      <Card title="Today">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
          <Stat label="Entries" value={String(todays.length)} />
          <Stat label="Alerts" value={count((i) => i.source === 'unit' && eventGroup(i.event.event) === 'alerts')} />
          <Stat label="Filling" value={count((i) => i.source === 'unit' && eventGroup(i.event.event) === 'fills')} />
          <Stat label="My actions" value={count((i) => i.source === 'phone')} />
        </View>
      </Card>

      <Card title="Timeline" action={actions.length && filter === 'actions' ? <TextLink label="Clear mine" icon={null} onPress={() => clearActions(deviceId)} /> : undefined}>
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
          <View>
            {shown.map((item) => {
              const day = dayLabel(item.ms, now);
              const header = day !== lastDay;
              lastDay = day;
              return (
                <View key={item.key}>
                  {header ? <Text style={[type.eyebrow, { color: t.ink2, paddingTop: space.md, paddingBottom: space.xs }]}>{day}</Text> : null}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${item.title}. ${item.sub}. Details`}
                    onPress={() => setOpen(item)}
                    style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, paddingVertical: space.sm, borderTopWidth: header ? 0 : 1, borderTopColor: t.line, opacity: pressed ? 0.6 : 1 })}
                  >
                    <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: toneWash(t, item.tone), alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name={item.icon} color={toneColor(t, item.tone)} size={17} />
                    </View>
                    <View style={{ flex: 1, gap: 1, minWidth: 0 }}>
                      <Text style={[type.label, { color: t.ink, fontSize: 14 }]} numberOfLines={1}>
                        {item.title}
                      </Text>
                      <Text style={[type.small, { color: item.tone === 'bad' || item.tone === 'warn' ? toneColor(t, item.tone) : t.ink2 }]} numberOfLines={1}>
                        {`${item.source === 'phone' ? 'You' : 'Unit'}${item.sub ? ` · ${item.sub}` : ''}`}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={[type.label, { color: t.ink, fontVariant: ['tabular-nums'] }]}>{item.ms ? clock(item.ms) : '--:--'}</Text>
                      <Muted>{item.ms ? formatAgo(now - item.ms) : 'no clock'}</Muted>
                    </View>
                    <Icon name="chevron" color={t.ink2} size={14} />
                  </Pressable>
                </View>
              );
            })}
          </View>
        ) : (
          <Empty
            icon={filter === 'actions' ? 'swap' : 'activity'}
            title={filter === 'actions' ? 'No requests sent yet' : all.length ? 'Nothing of this kind' : 'No activity yet'}
            text={
              filter === 'actions'
                ? 'When you turn the valve on or off, change the mode or save settings from this phone, the request and the unit\'s answer are listed here.'
                : all.length
                  ? 'The latest entries hold none of this kind.'
                  : 'The unit writes an entry when it starts, fills, changes mode or raises a fault.'
            }
          />
        )}
        {all.length ? (
          <Muted>
            "Unit" rows are the latest 60 events the unit recorded. "You" rows are requests sent from this phone and are kept on this phone only: requests from other phones show only as the unit's own events.
          </Muted>
        ) : null}
      </Card>

      {open ? <Details item={open} now={now} onClose={() => setOpen(null)} /> : null}
    </Page>
  );
}

export function Activity({ deviceId, live, onOpenStatus }: { deviceId: string; live: Live; onOpenStatus: () => void }) {
  const [view, setView] = useState<'events' | 'logbook'>('events');
  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: space.lg, paddingTop: space.sm, width: '100%', maxWidth: 760, alignSelf: 'center' }}>
        <Segmented
          label="View"
          value={view}
          onChange={setView}
          options={[
            { value: 'events', label: 'Activity' },
            { value: 'logbook', label: 'Maintenance' },
          ]}
        />
      </View>
      {view === 'events' ? <Events deviceId={deviceId} live={live} onOpenStatus={onOpenStatus} /> : <Logbook deviceId={deviceId} />}
    </View>
  );
}
