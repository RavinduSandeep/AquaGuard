// The AquaGuard tank: the picture the whole app is built around. The water
// height follows the level the unit reports; the surface moves gently while
// the reading is live and holds still when it is not, so a frozen picture
// always means "not current".
import { useEffect, useRef } from 'react';
import { Animated, Easing, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { type LevelState } from './logic';
import { motion, toneOnNavy, type, useReducedMotion, useTheme } from './ui';

const WAVE_H = 10;

export function TankVisual({
  percent,
  current,
  state,
  filling,
  start,
  stop,
  low,
  width = 128,
  height = 196,
}: {
  /** Last level the unit reported; undefined when it never reported one. */
  percent?: number;
  /** The reading can be trusted right now. */
  current: boolean;
  state: LevelState;
  /** The valve is commanded open and the unit is online. */
  filling: boolean;
  start?: number;
  stop?: number;
  low?: number;
  width?: number;
  height?: number;
}) {
  const t = useTheme();
  const reduced = useReducedMotion();
  const shown = Math.max(0, Math.min(100, percent ?? 0));
  const level = useRef(new Animated.Value(shown)).current;
  const wave = useRef(new Animated.Value(0)).current;
  const stream = useRef(new Animated.Value(0)).current;

  // The water moves to a new level instead of jumping.
  useEffect(() => {
    Animated.timing(level, { toValue: shown, duration: reduced ? 0 : motion.slow, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [shown, reduced, level]);

  // Surface movement only while the reading is live.
  useEffect(() => {
    if (!current || reduced) return;
    const loop = Animated.loop(Animated.timing(wave, { toValue: 1, duration: filling ? 2600 : 5200, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [current, reduced, filling, wave]);

  useEffect(() => {
    if (!filling || reduced) return;
    const loop = Animated.loop(Animated.timing(stream, { toValue: 1, duration: 420, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [filling, reduced, stream]);

  const inner = { w: width - 8, h: height - 8 };
  const y = (value: number) => 4 + (1 - value / 100) * inner.h;
  const top = state === 'critical' ? '#ff9189' : state === 'low' ? '#f5b85c' : t.cyan;
  const w = inner.w;
  const wavePath = `M0 ${WAVE_H / 2} Q${w / 4} 0 ${w / 2} ${WAVE_H / 2} T${w} ${WAVE_H / 2} T${w * 1.5} ${WAVE_H / 2} T${w * 2} ${WAVE_H / 2} V${WAVE_H} H0Z`;
  const marks = [
    { value: stop, label: 'Stop' },
    { value: start, label: 'Start' },
    { value: low, label: 'Low' },
  ].filter((m): m is { value: number; label: string } => m.value !== undefined);

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={current ? `Tank ${Math.round(shown)} percent full${filling ? ', valve commanded open' : ''}` : 'Tank, level unknown'}
      style={{ width: width + 46, height, flexDirection: 'row' }}
    >
      <View style={{ width, height, borderRadius: 26, borderWidth: 2, borderColor: 'rgba(255,255,255,0.34)', backgroundColor: 'rgba(255,255,255,0.05)', padding: 2 }}>
        <View style={{ flex: 1, borderRadius: 22, overflow: 'hidden' }}>
          {percent !== undefined ? (
            <Animated.View
              style={{
                position: 'absolute',
                left: 0,
                top: -WAVE_H / 2,
                width: inner.w,
                height: inner.h + WAVE_H,
                opacity: current ? 1 : 0.28,
                transform: [{ translateY: level.interpolate({ inputRange: [0, 100], outputRange: [inner.h, 0] }) }],
              }}
            >
              <Animated.View style={{ width: inner.w * 2, height: WAVE_H, transform: [{ translateX: wave.interpolate({ inputRange: [0, 1], outputRange: [0, -inner.w] }) }] }}>
                <Svg width={inner.w * 2} height={WAVE_H}>
                  <Path d={wavePath} fill={current ? top : '#a9c1d6'} />
                </Svg>
              </Animated.View>
              <Svg width={inner.w} height={inner.h} style={{ marginTop: -0.5 }}>
                <Defs>
                  <LinearGradient id="water" x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor={current ? top : '#a9c1d6'} />
                    <Stop offset="0.5" stopColor={current ? '#1f7fd9' : '#7f97ad'} />
                    <Stop offset="1" stopColor={current ? '#0a4f9c' : '#5e7389'} />
                  </LinearGradient>
                </Defs>
                <Rect width={inner.w} height={inner.h} fill="url(#water)" />
              </Svg>
            </Animated.View>
          ) : null}

          {/* Water arriving: follows the valve COMMAND, not a measured flow. */}
          {filling ? (
            <View style={{ position: 'absolute', left: inner.w * 0.72, top: 0, width: 4, height: Math.max(0, (1 - shown / 100) * inner.h), overflow: 'hidden' }}>
              <Animated.View style={{ transform: [{ translateY: stream.interpolate({ inputRange: [0, 1], outputRange: [-14, 0] }) }] }}>
                {Array.from({ length: Math.ceil(inner.h / 14) + 2 }, (_, i) => (
                  <View key={i} style={{ width: 4, height: 9, borderRadius: 2, marginBottom: 5, backgroundColor: t.cyan }} />
                ))}
              </Animated.View>
            </View>
          ) : null}

          {/* Quarter marks on the glass */}
          {[25, 50, 75].map((v) => (
            <View key={v} style={{ position: 'absolute', left: 0, top: y(v) - 4, width: 9, height: 1.5, backgroundColor: 'rgba(255,255,255,0.4)' }} />
          ))}
          {/* A soft highlight down the glass */}
          <View style={{ position: 'absolute', left: 12, top: 14, bottom: 14, width: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.10)' }} />
        </View>
      </View>

      {/* Start, stop and low points beside the tank */}
      <View style={{ width: 46, height }}>
        {marks.map((m) => (
          <View key={m.label} style={{ position: 'absolute', left: 3, top: y(m.value) - 7, flexDirection: 'row', alignItems: 'center', gap: 3 }}>
            <View style={{ width: 6, height: 1.5, backgroundColor: toneOnNavy('muted') }} />
            <Text style={[type.eyebrow, { color: toneOnNavy('muted'), fontSize: 9.5, letterSpacing: 0.4 }]}>{m.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** The deep-water gradient behind the tank card. */
export function DeepWater() {
  const t = useTheme();
  return (
    <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}>
      <Defs>
        <LinearGradient id="deep" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={t.navy} />
          <Stop offset="1" stopColor={t.navy2} />
        </LinearGradient>
      </Defs>
      <Rect width="100" height="100" fill="url(#deep)" />
    </Svg>
  );
}
