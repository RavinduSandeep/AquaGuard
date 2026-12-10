// The system's pulse: one moving line that says how the unit is. A steady
// heartbeat while it reports, a red flat line when it has gone silent, a red
// jagged line when it reports a fault. The word next to it always carries the
// meaning, so the line and its colour are never the only signal.
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { type Live } from './data';
import { demoActive, demoSimulate, demoSimulation } from './demo';
import { formatDuration, systemChecks, systemState, type SystemKind, type SystemState, type Tone } from './logic';
import { Button, Icon, Muted, radius, Segmented, Sheet, space, toneColor, toneWash, type, useReducedMotion, useTheme, type IconName } from './ui';

const PERIOD = 40;

/** One 40-unit stretch of the line for each state, drawn around the middle `m` of height `h`. */
function beat(kind: SystemKind, x: number, m: number, h: number): string {
  if (kind === 'offline' || kind === 'noCloud' || kind === 'connecting') return `H${x + PERIOD}`;
  if (kind === 'fault') return `L${x + 5} ${m} L${x + 9} 2 L${x + 14} ${h - 2} L${x + 19} 4 L${x + 24} ${h - 4} L${x + 29} ${m} H${x + PERIOD}`;
  if (kind === 'asleep') return `Q${x + 10} ${m - 5} ${x + 20} ${m} T${x + PERIOD} ${m}`;
  return `H${x + 13} L${x + 16} ${m - 3} L${x + 19} ${m} H${x + 21} L${x + 24} 2 L${x + 28} ${h - 2} L${x + 31} ${m} H${x + PERIOD}`;
}
const SPEED: Partial<Record<SystemKind, number>> = { ok: 1500, attention: 1500, fault: 800, asleep: 4200 };

export function PulseTrace({ kind, color, width, height = 18, strokeWidth = 2 }: { kind: SystemKind; color: string; width: number; height?: number; strokeWidth?: number }) {
  const reduced = useReducedMotion();
  const run = useRef(new Animated.Value(0)).current;
  const speed = SPEED[kind];
  const flat = !speed;
  useEffect(() => {
    if (reduced) return;
    // A moving line scrolls by one beat; a flat line blinks its end dot instead.
    const loop = Animated.loop(
      flat
        ? Animated.sequence([
            Animated.timing(run, { toValue: 1, duration: 700, useNativeDriver: true }),
            Animated.timing(run, { toValue: 0, duration: 700, useNativeDriver: true }),
          ])
        : Animated.timing(run, { toValue: 1, duration: speed, easing: Easing.linear, useNativeDriver: true }),
    );
    loop.start();
    return () => {
      loop.stop();
      run.setValue(0);
    };
  }, [reduced, flat, speed, run]);

  const m = height / 2;
  const count = Math.ceil(width / PERIOD) + 1;
  let d = `M0 ${m}`;
  for (let i = 0; i < count; i++) d += ' ' + beat(kind, i * PERIOD, m, height);
  const dot = Math.min(6, height - 4);

  return (
    <View style={{ width, height, overflow: 'hidden' }}>
      <Animated.View style={{ width: count * PERIOD, height, transform: [{ translateX: flat ? 0 : run.interpolate({ inputRange: [0, 1], outputRange: [0, -PERIOD] }) }] }}>
        <Svg width={count * PERIOD} height={height}>
          <Path d={d} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" fill="none" opacity={flat ? 0.75 : 1} />
        </Svg>
      </Animated.View>
      {flat ? (
        <Animated.View
          style={{ position: 'absolute', right: 0, top: m - dot / 2, width: dot, height: dot, borderRadius: dot, backgroundColor: color, opacity: reduced ? 1 : run.interpolate({ inputRange: [0, 1], outputRange: [1, 0.15] }) }}
        />
      ) : null}
    </View>
  );
}

export const useSystemState = (live: Live): SystemState => systemState(live.status, live, live.serverNow);

/** The status in the header. Tap it for the full list of checks. */
export function StatusPill({ live, onPress }: { live: Live; onPress: () => void }) {
  const t = useTheme();
  const s = useSystemState(live);
  const solid = s.tone === 'bad';
  const fg = solid ? t.onAlarm : s.tone === 'muted' ? t.ink : toneColor(t, s.tone);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`System status: ${s.label}. ${s.title}`}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        height: 34,
        paddingHorizontal: 11,
        borderRadius: radius.pill,
        backgroundColor: solid ? t.alarm : toneWash(t, s.tone),
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <PulseTrace kind={s.kind} color={fg} width={30} height={16} />
      <Text style={[type.label, { color: fg }]} numberOfLines={1}>
        {s.label}
      </Text>
    </Pressable>
  );
}

const ALARM_ICON: Partial<Record<SystemKind, IconName>> = { offline: 'offline', noCloud: 'offline', fault: 'alert' };

/** How long the unit has been silent, counted up while the strip is shown. */
function silentFor(live: Live): string | null {
  const at = live.status?.updatedAt;
  return at ? formatDuration(Math.max(0, Math.round((live.serverNow - at) / 1000))) : null;
}

/**
 * The red strip under the header. It appears only when something is wrong
 * enough to be red: no connection, a silent unit, or a fault. The line along
 * its lower edge is flat for silence and jagged for a fault.
 */
export function AlarmStrip({ live, onPress }: { live: Live; onPress: () => void }) {
  const t = useTheme();
  const s = useSystemState(live);
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const halo = useRef(new Animated.Value(0)).current;
  const on = s.tone === 'bad';
  useEffect(() => {
    if (!on || reduced) return;
    const loop = Animated.loop(Animated.timing(halo, { toValue: 1, duration: 1800, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => {
      loop.stop();
      halo.setValue(0);
    };
  }, [on, reduced, halo]);
  if (!on) return null;
  const silent = s.kind === 'offline' ? silentFor(live) : null;
  const eyebrow = s.kind === 'fault' ? 'Fault reported by the unit' : silent ? `No signal for ${silent}` : 'No signal';

  return (
    <Pressable
      accessibilityRole="alert"
      accessibilityLabel={`${s.title}. ${s.detail} Open system status`}
      onPress={onPress}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={({ pressed }) => ({ borderRadius: radius.lg, overflow: 'hidden', backgroundColor: t.alarm, opacity: pressed ? 0.9 : 1 })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.sm }}>
        <View style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
          {reduced ? null : (
            <Animated.View
              style={{
                position: 'absolute',
                width: 40,
                height: 40,
                borderRadius: 20,
                backgroundColor: t.onAlarm,
                opacity: halo.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] }),
                transform: [{ scale: halo.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1.5] }) }],
              }}
            />
          )}
          <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: t.onAlarm, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={ALARM_ICON[s.kind] ?? 'alert'} color={t.alarm} size={20} />
          </View>
        </View>
        <View style={{ flex: 1, gap: 1, minWidth: 0 }}>
          <Text style={[type.eyebrow, { color: t.onAlarm, opacity: 0.85, fontVariant: ['tabular-nums'] }]} numberOfLines={1}>
            {eyebrow}
          </Text>
          <Text style={[type.heading, { color: t.onAlarm }]}>{s.title}</Text>
          <Text style={[type.small, { color: t.onAlarm, opacity: 0.9 }]}>{s.detail}</Text>
        </View>
        <Icon name="chevron" color={t.onAlarm} size={18} />
      </View>
      {width ? (
        <View style={{ opacity: 0.6 }}>
          <PulseTrace kind={s.kind} color={t.onAlarm} width={width} height={16} strokeWidth={1.6} />
        </View>
      ) : (
        <View style={{ height: 16 }} />
      )}
    </Pressable>
  );
}

const CHECK_ICON: Record<Tone, IconName> = { ok: 'check', info: 'info', warn: 'alert', bad: 'alert', muted: 'info' };

/** Every check behind the status, one row each. */
export function StatusSheet({ visible, onClose, live, onActivity }: { visible: boolean; onClose: () => void; live: Live; onActivity: () => void }) {
  const t = useTheme();
  const s = useSystemState(live);
  const [width, setWidth] = useState(0);
  const checks = systemChecks(live.status, live, live.serverNow);
  const solid = s.tone === 'bad';
  const fg = solid ? t.onAlarm : s.tone === 'muted' ? t.ink : toneColor(t, s.tone);
  return (
    <Sheet visible={visible} title="System status" onClose={onClose}>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ borderRadius: radius.lg, overflow: 'hidden', backgroundColor: solid ? t.alarm : toneWash(t, s.tone) }}>
        <View style={{ padding: space.lg, paddingBottom: space.sm, gap: 2 }}>
          <Text style={[type.eyebrow, { color: fg, opacity: 0.85 }]}>{s.label}</Text>
          <Text style={[type.heading, { color: solid ? t.onAlarm : t.ink }]}>{s.title}</Text>
          <Text style={[type.small, { color: solid ? t.onAlarm : t.ink2 }]}>{s.detail}</Text>
        </View>
        {width ? <PulseTrace kind={s.kind} color={fg} width={width} height={26} /> : <View style={{ height: 26 }} />}
        <View style={{ height: space.sm }} />
      </View>

      <View>
        {checks.map((c, i) => (
          <View key={c.key} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.md, paddingVertical: 9, borderTopWidth: i ? 1 : 0, borderTopColor: t.line }}>
            <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: toneWash(t, c.tone), alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={CHECK_ICON[c.tone]} color={toneColor(t, c.tone)} size={14} />
            </View>
            <Text style={[type.body, { color: t.ink, flex: 1 }]}>{c.label}</Text>
            <Text style={[type.label, { color: c.tone === 'muted' || c.tone === 'ok' ? t.ink2 : toneColor(t, c.tone), flexShrink: 1, maxWidth: '52%', textAlign: 'right' }]}>{c.value}</Text>
          </View>
        ))}
      </View>

      {s.kind === 'offline' ? (
        <Muted>Check that the unit has power, that its Wi-Fi router is on, and that the internet is working at the tank. The unit keeps protecting the tank on its own while it is offline.</Muted>
      ) : null}
      <Muted>The valve row is the unit's command. There is no flow sensor, so nothing here proves the valve moved.</Muted>
      <Button
        label="Open Activity"
        onPress={() => {
          onClose();
          onActivity();
        }}
      />

      {demoActive() ? (
        <View style={{ gap: space.sm, borderTopWidth: 1, borderTopColor: t.line, paddingTop: space.md }}>
          <Segmented
            label="Demo only: show a state"
            value={demoSimulation()}
            onChange={demoSimulate}
            options={[
              { value: 'normal', label: 'Normal' },
              { value: 'offline', label: 'Offline' },
              { value: 'fault', label: 'Fault' },
            ]}
          />
          <Muted>This switch exists only in the demo, so the offline and fault looks can be seen without a real problem.</Muted>
        </View>
      ) : null}
    </Sheet>
  );
}
