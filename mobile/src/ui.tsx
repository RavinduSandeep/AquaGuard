// The AquaGuard design system: colour, type, spacing and motion tokens, and
// the shared building blocks every screen is made from. Screens should not
// invent their own colours, radii or font sizes.
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Easing,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  useColorScheme,
  useWindowDimensions,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { type Tone } from './logic';

// ------------------------------------------------------------------ tokens

/** Spacing steps. Everything is a multiple of 4. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 16, xl: 22, pill: 999 } as const;
/** Animation lengths in milliseconds. */
export const motion = { fast: 120, base: 220, slow: 600 } as const;
/** Smallest thing a finger should have to hit. */
export const TOUCH = 44;
/** From this width up the app uses the sidebar layout. */
export const WIDE = 920;

export const type = {
  display: { fontSize: 56, lineHeight: 58, fontWeight: '700', letterSpacing: -1.5 },
  title: { fontSize: 20, lineHeight: 26, fontWeight: '700', letterSpacing: -0.3 },
  heading: { fontSize: 16, lineHeight: 22, fontWeight: '700', letterSpacing: -0.1 },
  body: { fontSize: 15, lineHeight: 21, fontWeight: '400' },
  label: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
  small: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
  eyebrow: { fontSize: 11, lineHeight: 14, fontWeight: '700', letterSpacing: 0.9, textTransform: 'uppercase' },
} as const satisfies Record<string, TextStyle>;

const light = {
  bg: '#f0f4f8',
  card: '#ffffff',
  sunken: '#e8eef4',
  ink: '#0a1f33',
  ink2: '#51647a',
  line: '#dce5ed',
  accent: '#0a5fb4',
  onAccent: '#ffffff',
  // The deep-water surface used for the tank card, the sidebar and the brand.
  navy: '#071c30',
  navy2: '#0d3052',
  onNavy: '#f1f7fc',
  onNavy2: '#a9c1d6',
  navyLine: 'rgba(255,255,255,0.12)',
  cyan: '#35c4e8',
  water: '#1f7fd9', // chart series
  waterWash: 'rgba(31,127,217,0.10)',
  fillBand: 'rgba(27,175,122,0.16)',
  ok: '#177a3c',
  warn: '#955200',
  bad: '#b7241d',
  onBad: '#ffffff',
  // The solid red of the alarm strip and the status pill: the same strong red in both themes.
  alarm: '#c4281f',
  onAlarm: '#ffffff',
  info: '#0a5fb4',
  okWash: '#e4f4ea',
  warnWash: '#fdf0dc',
  badWash: '#fde8e6',
  infoWash: '#e3effb',
  mutedWash: '#e8eef4',
  scrim: 'rgba(4,14,26,0.5)',
  shadow: '0 1px 2px rgba(10,31,51,0.06), 0 6px 20px rgba(10,31,51,0.05)',
  shadowUp: '0 -8px 30px rgba(10,31,51,0.16)',
};
const dark: typeof light = {
  bg: '#050f1a',
  card: '#0c1c2d',
  sunken: '#081624',
  ink: '#eaf2f9',
  ink2: '#9bb0c4',
  line: '#1b3147',
  accent: '#5ab8f7',
  onAccent: '#04121f',
  navy: '#0a2138',
  navy2: '#0f3a61',
  onNavy: '#f1f7fc',
  onNavy2: '#a9c1d6',
  navyLine: 'rgba(255,255,255,0.12)',
  cyan: '#4fd2f2',
  water: '#3d94e8',
  waterWash: 'rgba(61,148,232,0.16)',
  fillBand: 'rgba(25,158,112,0.24)',
  ok: '#5fd08a',
  warn: '#f2ad4e',
  bad: '#ff8178',
  onBad: '#2a0806',
  alarm: '#d0312a',
  onAlarm: '#ffffff',
  info: '#6cbcf5',
  okWash: 'rgba(95,208,138,0.13)',
  warnWash: 'rgba(242,173,78,0.13)',
  badWash: 'rgba(255,129,120,0.14)',
  infoWash: 'rgba(108,188,245,0.13)',
  mutedWash: 'rgba(155,176,196,0.10)',
  scrim: 'rgba(0,0,0,0.6)',
  shadow: '0 1px 2px rgba(0,0,0,0.3)',
  shadowUp: '0 -8px 30px rgba(0,0,0,0.5)',
};
export type Theme = typeof light;

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}

export function toneColor(t: Theme, tone: Tone): string {
  return { ok: t.ok, info: t.info, warn: t.warn, bad: t.bad, muted: t.ink2 }[tone];
}
export function toneWash(t: Theme, tone: Tone): string {
  return { ok: t.okWash, info: t.infoWash, warn: t.warnWash, bad: t.badWash, muted: t.mutedWash }[tone];
}
/** Status colours that stay readable on the navy surface, in both themes. */
export function toneOnNavy(tone: Tone): string {
  return { ok: '#6fdc99', info: '#7cc8fa', warn: '#f5b85c', bad: '#ff9189', muted: '#a9c1d6' }[tone];
}

/** Text inside a drawing falls back to a serif face on the web without this. */
export const SVG_FONT = Platform.OS === 'web' ? 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' : undefined;
const nums: TextStyle = { fontVariant: ['tabular-nums'] };

// ------------------------------------------------------------------- hooks

/** True when the person has asked the system for less motion. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduced).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => sub.remove();
  }, []);
  return reduced;
}

export function useLayout() {
  const { width } = useWindowDimensions();
  return { width, wide: width >= WIDE, compact: width < 360 };
}

// --------------------------------------------------------------- surfaces

export function Card({
  title,
  action,
  children,
  style,
}: {
  title?: string;
  /** Something small for the right of the title row. */
  action?: ReactNode;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: t.card, borderColor: t.line, boxShadow: t.shadow }, style]}>
      {title || action ? (
        <View style={styles.cardHead}>
          {title ? (
            <Text accessibilityRole="header" style={[type.eyebrow, { color: t.ink2, flex: 1 }]}>
              {title}
            </Text>
          ) : (
            <View style={{ flex: 1 }} />
          )}
          {action}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function Row({ label, value, tone }: { label: string; value: string; tone?: Tone }) {
  const t = useTheme();
  return (
    <View style={[styles.row, { borderTopColor: t.line }]}>
      <Text style={[type.small, { color: t.ink2, flexShrink: 1 }]}>{label}</Text>
      <Text style={[type.label, nums, { color: tone ? toneColor(t, tone) : t.ink, flex: 1, textAlign: 'right' }]}>{value}</Text>
    </View>
  );
}

export function Muted({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const t = useTheme();
  return <Text style={[type.small, { color: t.ink2 }, style]}>{children}</Text>;
}

// ---------------------------------------------------------------- controls

export function Button({
  label,
  onPress,
  kind = 'plain',
  disabled,
  busy,
  icon,
  style,
}: {
  label: string;
  onPress: () => void;
  kind?: 'plain' | 'primary' | 'danger' | 'ghost';
  disabled?: boolean;
  busy?: boolean;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const bg = kind === 'primary' ? t.accent : kind === 'danger' ? t.bad : kind === 'ghost' ? 'transparent' : t.card;
  const fg = kind === 'primary' ? t.onAccent : kind === 'danger' ? t.onBad : kind === 'ghost' ? t.accent : t.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled || !!busy, busy: !!busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: bg,
          borderColor: kind === 'plain' ? t.line : 'transparent',
          opacity: disabled ? 0.42 : 1,
          transform: [{ scale: pressed ? 0.975 : 1 }],
        },
        pressed && kind === 'plain' ? { backgroundColor: t.sunken } : null,
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon ? <Icon name={icon} color={fg} size={18} /> : null}
          <Text style={[styles.buttonText, { color: fg }]}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

/** A small text action, for the corner of a card. */
export function TextLink({ label, onPress, icon = 'chevron', disabled }: { label: string; onPress: () => void; icon?: IconName | null; disabled?: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={14}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 3, opacity: disabled ? 0.45 : pressed ? 0.6 : 1 })}
    >
      {icon && icon !== 'chevron' ? <Icon name={icon} color={t.accent} size={14} /> : null}
      <Text style={[type.label, { color: t.accent }]}>{label}</Text>
      {icon === 'chevron' ? <Icon name="chevron" color={t.accent} size={14} /> : null}
    </Pressable>
  );
}

export function Field({ label, unit, ...input }: { label: string; unit?: string } & TextInputProps) {
  const t = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={[type.label, { color: t.ink2 }]}>
        {label}
        {unit ? ` (${unit})` : ''}
      </Text>
      <TextInput
        placeholderTextColor={t.ink2}
        accessibilityLabel={label}
        {...input}
        onFocus={(e) => {
          setFocused(true);
          input.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          input.onBlur?.(e);
        }}
        style={[
          styles.input,
          { borderColor: focused ? t.accent : t.line, color: t.ink, backgroundColor: t.sunken, opacity: input.editable === false ? 0.6 : 1 },
          input.multiline ? { minHeight: 84, textAlignVertical: 'top' } : null,
        ]}
      />
    </View>
  );
}

/** A labelled switch on one line, with an optional explanation under the label. */
export function ToggleRow({
  label,
  help,
  value,
  onChange,
  disabled,
  busy,
}: {
  label: string;
  help?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  busy?: boolean;
}) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: TOUCH }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[type.body, { color: t.ink, fontWeight: '600' }]}>{label}</Text>
        {help ? <Muted>{help}</Muted> : null}
      </View>
      {busy ? <ActivityIndicator color={t.accent} /> : null}
      <Switch
        value={value}
        disabled={disabled || busy}
        onValueChange={onChange}
        accessibilityLabel={label}
        trackColor={{ false: t.line, true: t.accent }}
        {...(Platform.OS === 'web' ? { activeThumbColor: '#ffffff' } : null)}
      />
    </View>
  );
}

/** One choice out of a few, as a single pill-shaped control. */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  disabled,
  label,
}: {
  options: { value: T; label: string; busy?: boolean }[];
  value: T;
  onChange: (v: T) => void;
  disabled?: boolean;
  label: string;
}) {
  const t = useTheme();
  const { compact } = useLayout();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[styles.segmented, { backgroundColor: t.sunken, opacity: disabled ? 0.55 : 1 }]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on, disabled: !!disabled }}
            disabled={disabled || on}
            onPress={() => onChange(o.value)}
            style={[styles.segment, on ? { backgroundColor: t.card, boxShadow: t.shadow } : null]}
          >
            {o.busy ? (
              <ActivityIndicator color={t.accent} />
            ) : (
              <Text numberOfLines={1} style={[type.label, { color: on ? t.ink : t.ink2, fontWeight: on ? '700' : '600' }, compact ? { fontSize: 12, letterSpacing: -0.2 } : null]}>
                {o.label}
              </Text>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

// ------------------------------------------------------------------ status

const NOTICE_ICON: Record<Tone, IconName> = { ok: 'check', info: 'info', warn: 'alert', bad: 'alert', muted: 'info' };

export function Notice({ tone, text, action }: { tone: Tone; text: string; action?: ReactNode }) {
  const t = useTheme();
  const solid = tone === 'bad';
  const fg = solid ? t.onAlarm : tone === 'muted' ? t.ink : toneColor(t, tone);
  return (
    <View accessibilityRole="alert" style={[styles.notice, { backgroundColor: solid ? t.alarm : toneWash(t, tone) }]}>
      <View style={{ paddingTop: 1 }}>
        <Icon name={NOTICE_ICON[tone]} color={fg} size={18} />
      </View>
      <Text style={[type.label, { color: fg, flex: 1 }]}>{text}</Text>
      {action}
    </View>
  );
}

/** Small rounded status label. Colour is never the only signal: it always carries text. */
export function Chip({ label, tone = 'muted' }: { label: string; tone?: Tone }) {
  const t = useTheme();
  return (
    <View style={[styles.chip, { backgroundColor: toneWash(t, tone) }]}>
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: toneColor(t, tone) }} />
      <Text style={[type.label, { color: tone === 'muted' ? t.ink : toneColor(t, tone) }]}>{label}</Text>
    </View>
  );
}

/**
 * The live-connection dot. It pulses slowly while live so "live" and "frozen"
 * look different at a glance; it holds still when offline or with reduced
 * motion.
 */
export function LiveDot({ live, color, size = 9 }: { live: boolean; color: string; size?: number }) {
  const reduced = useReducedMotion();
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!live || reduced) return;
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 2200, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => {
      loop.stop();
      pulse.setValue(0);
    };
  }, [live, reduced, pulse]);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {live && !reduced ? (
        <Animated.View
          style={{
            position: 'absolute',
            width: size,
            height: size,
            borderRadius: size,
            backgroundColor: color,
            opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }),
            transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 2.6] }) }],
          }}
        />
      ) : null}
      <View style={{ width: size, height: size, borderRadius: size, backgroundColor: color }} />
    </View>
  );
}

/** A grey block that stands in for content that has not arrived yet. */
export function Skeleton({ height = 16, width = '100%', style }: { height?: number; width?: number | `${number}%`; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const reduced = useReducedMotion();
  const fade = useRef(new Animated.Value(0.55)).current;
  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(fade, { toValue: 1, duration: 800, useNativeDriver: true }),
        Animated.timing(fade, { toValue: 0.55, duration: 800, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduced, fade]);
  return <Animated.View accessibilityElementsHidden style={[{ height, width, borderRadius: radius.sm, backgroundColor: t.sunken, opacity: fade }, style]} />;
}

export function Empty({ icon, title, text }: { icon: IconName; title: string; text: string }) {
  const t = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: space.sm, paddingVertical: space.xxl, paddingHorizontal: space.lg }}>
      <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: t.sunken, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} color={t.ink2} size={24} />
      </View>
      <Text style={[type.heading, { color: t.ink, textAlign: 'center' }]}>{title}</Text>
      <Muted style={{ textAlign: 'center', maxWidth: 320 }}>{text}</Muted>
    </View>
  );
}

/** A number with a caption, for the compact overview strips. */
export function Stat({ label, value, tone, sub }: { label: string; value: string; tone?: Tone; sub?: string }) {
  const t = useTheme();
  return (
    <View style={{ flexGrow: 1, flexBasis: 104, gap: 2, minWidth: 0 }}>
      <Text style={[type.eyebrow, { color: t.ink2 }]} numberOfLines={1}>
        {label}
      </Text>
      <Text style={[type.title, nums, { color: tone ? toneColor(t, tone) : t.ink }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {sub ? <Muted>{sub}</Muted> : null}
    </View>
  );
}

// ------------------------------------------------------------------ motion

/** Content that eases in when a page opens. No movement with reduced motion. */
export function FadeIn({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduced = useReducedMotion();
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(a, { toValue: 1, duration: motion.base, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [a]);
  return (
    <Animated.View style={[{ flex: 1, opacity: a, transform: reduced ? [] : [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }, style]}>
      {children}
    </Animated.View>
  );
}

/** A page: scrolls, keeps its content at a readable width, eases in. */
export function Page({ children, maxWidth = 760, keyboard }: { children: ReactNode; maxWidth?: number; keyboard?: boolean }) {
  const { wide } = useLayout();
  return (
    <FadeIn>
      <ScrollView
        keyboardShouldPersistTaps={keyboard ? 'handled' : undefined}
        contentContainerStyle={[styles.screen, { maxWidth, padding: wide ? space.xxl : space.lg, paddingBottom: space.xxxl }]}
      >
        {children}
      </ScrollView>
    </FadeIn>
  );
}

// ------------------------------------------------------------------ sheets

/**
 * A panel for a decision or a short form. On a phone it rises from the
 * bottom edge, within thumb reach; on a wide screen it is a centred dialog.
 */
export function Sheet({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const t = useTheme();
  const { wide } = useLayout();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const rise = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!visible) return rise.setValue(0);
    Animated.timing(rise, { toValue: 1, duration: reduced ? 0 : motion.base, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [visible, reduced, rise]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: wide ? 'center' : 'flex-end', alignItems: wide ? 'center' : 'stretch' }}>
        <Pressable accessibilityLabel="Close" onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: t.scrim }]} />
        <Animated.View
          accessibilityViewIsModal
          style={[
            {
              backgroundColor: t.card,
              boxShadow: t.shadowUp,
              maxHeight: '88%',
              transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [wide ? 12 : 40, 0] }) }],
            },
            wide
              ? { width: 460, borderRadius: radius.xl }
              : { borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingBottom: Math.max(insets.bottom, space.sm) },
          ]}
        >
          {wide ? null : <View style={{ alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: t.line, marginTop: space.sm }} />}
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: space.xl, paddingRight: space.sm, paddingTop: space.sm }}>
            <Text accessibilityRole="header" style={[type.title, { color: t.ink, flex: 1 }]}>
              {title}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={{ width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="close" color={t.ink2} size={20} />
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.xl, paddingTop: space.sm, gap: space.md }}>
            {children}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

// ------------------------------------------------------------------ toasts

type Toast = { id: number; tone: Tone; text: string };
const ToastContext = createContext<(tone: Tone, text: string) => void>(() => {});

/** `toast('ok', 'Saved')`: a short message that does not move the page. */
export const useToast = () => useContext(ToastContext);

export function ToastHost({ children, bottom = 0 }: { children: ReactNode; bottom?: number }) {
  const t = useTheme();
  const [items, setItems] = useState<Toast[]>([]);
  const next = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const dismiss = useCallback((id: number) => setItems((list) => list.filter((i) => i.id !== id)), []);
  const push = useCallback(
    (tone: Tone, text: string) => {
      const id = ++next.current;
      setItems((list) => [...list.slice(-2), { id, tone, text }]);
      // A refusal or failure stays up longer than a success.
      timers.current.push(setTimeout(() => dismiss(id), tone === 'ok' || tone === 'info' ? 3500 : 8000));
    },
    [dismiss],
  );
  const value = useMemo(() => push, [push]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: bottom + space.md, alignItems: 'center', gap: space.sm, paddingHorizontal: space.lg }}>
        {items.map((item) => (
          <ToastCard key={item.id} item={item} onClose={() => dismiss(item.id)} t={t} />
        ))}
      </View>
    </ToastContext.Provider>
  );
}

function ToastCard({ item, onClose, t }: { item: Toast; onClose: () => void; t: Theme }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(a, { toValue: 1, duration: motion.base, useNativeDriver: true }).start();
  }, [a]);
  return (
    <Animated.View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={{
        opacity: a,
        transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        width: '100%',
        maxWidth: 440,
        backgroundColor: t.navy,
        borderRadius: radius.md,
        paddingLeft: space.lg,
        boxShadow: t.shadowUp,
      }}
    >
      <Icon name={NOTICE_ICON[item.tone]} color={toneOnNavy(item.tone)} size={18} />
      <Text style={[type.label, { color: t.onNavy, flex: 1, paddingVertical: space.md }]}>{item.text}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Dismiss" onPress={onClose} style={{ width: TOUCH, minHeight: TOUCH, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="close" color={t.onNavy2} size={16} />
      </Pressable>
    </Animated.View>
  );
}

// ------------------------------------------------------------------- icons

export type IconName =
  | 'tank'
  | 'chart'
  | 'auto'
  | 'activity'
  | 'settings'
  | 'check'
  | 'alert'
  | 'info'
  | 'close'
  | 'chevron'
  | 'refresh'
  | 'valve'
  | 'clock'
  | 'shield'
  | 'device'
  | 'offline'
  | 'menu'
  | 'logbook'
  | 'swap';

/** Line icons on a 24-unit grid, drawn here so no icon font is needed. */
export function Icon({ name, color, size = 22 }: { name: IconName; color: string; size?: number }) {
  const line = { stroke: color, strokeWidth: 1.9, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  const d: Partial<Record<IconName, string>> = {
    tank: 'M12 3.2S5.8 9.9 5.8 14.4a6.2 6.2 0 0 0 12.4 0C18.2 9.9 12 3.2 12 3.2ZM9 15a3 3 0 0 0 3 3',
    chart: 'M4 20h16M5 15.5l4.5-4.5 3.5 3L19.5 7',
    auto: 'M12 3v3M12 18v3M4.2 7.5l2.6 1.5M17.2 15l2.6 1.5M4.2 16.5 6.8 15M17.2 9l2.6-1.5',
    activity: 'M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 2h-14l1.5-2ZM10 20.5a2.2 2.2 0 0 0 4 0',
    settings: 'M4 7h9M19 7h1M4 17h1M11 17h9',
    check: 'M5 12.5l4.5 4.5L19 7.5',
    alert: 'M12 4.5 3.5 19.5h17L12 4.5ZM12 10.5v4M12 17.3v.1',
    info: 'M12 11v5.5M12 7.6v.1',
    close: 'M6 6l12 12M18 6 6 18',
    chevron: 'M9 6l6 6-6 6',
    refresh: 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v3.2h-3.2',
    valve: 'M4 9l16 8V9L4 17V9ZM12 13V7M9 7h6',
    clock: 'M12 7.5V12l3 2',
    shield: 'M12 3.5 5 6v5.5c0 4.2 2.9 7.6 7 9 4.1-1.4 7-4.8 7-9V6l-7-2.5ZM9.2 12l2 2 3.8-4',
    device: 'M7 4h10a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM10 8h4M12 16.3v.1',
    offline: 'M4 4l16 16M8.5 16.2a5 5 0 0 1 5.6-.8M5.3 12.8a9.6 9.6 0 0 1 4-2.3M12.5 9.9a9.6 9.6 0 0 1 6.2 2.9M12 19.6v.1',
    menu: 'M4 7h16M4 12h16M4 17h16',
    logbook: 'M6 4h11a1 1 0 0 1 1 1v15H7a1 1 0 0 1-1-1V4ZM9.5 8.5h5M9.5 12.5h5',
    swap: 'M7 8h12l-3-3M17 16H5l3 3',
  };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path {...line} d={d[name]} />
      {name === 'auto' ? <Circle {...line} cx={12} cy={12} r={3.6} /> : null}
      {name === 'settings' ? (
        <>
          <Circle {...line} cx={16} cy={7} r={2.5} />
          <Circle {...line} cx={8} cy={17} r={2.5} />
        </>
      ) : null}
      {name === 'info' || name === 'clock' ? <Circle {...line} cx={12} cy={12} r={8.5} /> : null}
    </Svg>
  );
}

/** Wi-Fi strength as four bars. The word next to it carries the meaning. */
export function SignalBars({ bars, color, dim }: { bars: number; color: string; dim: string }) {
  return (
    <Svg width={20} height={16} viewBox="0 0 20 16">
      {[0, 1, 2, 3].map((i) => (
        <Rect key={i} x={i * 5} y={12 - i * 4} width={3.5} height={4 + i * 4} rx={1} fill={i < bars ? color : dim} />
      ))}
    </Svg>
  );
}

/** The AquaGuard mark: a drop with a level line inside it. */
export function Logo({ size = 28 }: { size?: number }) {
  const t = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" accessibilityLabel="AquaGuard">
      <Rect width={32} height={32} rx={9} fill={t.navy2} />
      <Path d="M16 5.5S8.5 13.4 8.5 18.6a7.5 7.5 0 0 0 15 0C23.5 13.4 16 5.5 16 5.5Z" fill="none" stroke={t.cyan} strokeWidth={2} strokeLinejoin="round" />
      <Path d="M9.4 19.5c2.2-1.5 4.4 1.5 6.6 0s4.4 1.5 6.6 0a6.7 6.7 0 0 1-13.2 0Z" fill={t.cyan} />
    </Svg>
  );
}

export function Wordmark({ color }: { color: string }) {
  return (
    <Text style={{ color, fontSize: 18, fontWeight: '700', letterSpacing: -0.4 }}>
      Aqua<Text style={{ fontWeight: '400' }}>Guard</Text>
    </Text>
  );
}

// ------------------------------------------------------------------ styles

export const styles = StyleSheet.create({
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.lg, padding: space.lg, gap: space.md },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 20 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: space.md, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth },
  button: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    flexDirection: 'row',
    gap: space.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontSize: 15, lineHeight: 20, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
  field: { gap: 6 },
  input: { minHeight: 48, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: 10, fontSize: 16 },
  notice: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start', borderRadius: radius.md, paddingVertical: 10, paddingHorizontal: space.md },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: radius.pill, paddingVertical: 5, paddingHorizontal: 10 },
  segmented: { flexDirection: 'row', borderRadius: radius.md, padding: 3, gap: 2 },
  segment: { flex: 1, minHeight: TOUCH - 4, borderRadius: radius.md - 3, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  screen: { padding: space.lg, gap: space.lg, paddingBottom: space.xxxl, width: '100%', maxWidth: 760, alignSelf: 'center' },
});
