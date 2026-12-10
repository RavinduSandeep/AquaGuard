// AquaGuard phone app (Android, iOS and web from one codebase).
// Shows the tank remotely through Firebase and lets the owner enter data:
// settings, maintenance records and the installation record.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut, type User } from 'firebase/auth';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { rememberPin, useDevice, type Live } from './src/data';
import { DEMO_DEVICE_ID, startDemo, stopDemo } from './src/demo';
import { fb, firebaseConfigured } from './src/firebase';
import { formatAgo, isSleeping, normalizeDeviceId, parseSavedUnits, removeUnit, unitLabel, upsertUnit, type SavedUnit } from './src/logic';
import { Activity } from './src/screens/Activity';
import { Analytics } from './src/screens/Analytics';
import { Automation } from './src/screens/Automation';
import { Dashboard } from './src/screens/Dashboard';
import { Settings, type SettingsView } from './src/screens/Settings';
import { UnitSwitcher } from './src/screens/Units';
import { DeepWater } from './src/Tank';
import { Button, Card, Field, Icon, LiveDot, Logo, Muted, Notice, radius, space, ToastHost, toneOnNavy, TOUCH, type, useLayout, useTheme, Wordmark, type IconName } from './src/ui';
import { APP_VERSION } from './src/version';

const DEVICE_KEY = 'aquaguard.deviceId'; // the unit shown now
const UNITS_KEY = 'aquaguard.units'; // every unit saved on this phone
const TABS = ['Dashboard', 'Analytics', 'Automation', 'Activity', 'Settings'] as const;
type Tab = (typeof TABS)[number];
const TAB_ICONS: Record<Tab, IconName> = { Dashboard: 'tank', Analytics: 'chart', Automation: 'auto', Activity: 'activity', Settings: 'settings' };
const TAB_SHORT: Record<Tab, string> = { Dashboard: 'Home', Analytics: 'Analytics', Automation: 'Auto', Activity: 'Activity', Settings: 'Settings' };

function authMessage(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found')) {
    return 'Wrong e-mail or password';
  }
  if (code.includes('too-many-requests')) return 'Too many attempts. Try again later';
  if (code.includes('network')) return 'No internet connection';
  return 'Could not sign in';
}

function Shell({ children }: { children: React.ReactNode }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }}>
      <StatusBar style="auto" />
      {children}
    </View>
  );
}

type Who = { email: string | null };

/** The frame of the screens shown before a unit is open: brand above, form below. */
function Welcome({ children }: { children: React.ReactNode }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: space.lg, paddingBottom: space.lg + insets.bottom }} keyboardShouldPersistTaps="handled">
        <View style={{ width: '100%', maxWidth: 440, alignSelf: 'center', gap: space.lg }}>
          <View style={{ borderRadius: radius.xl, overflow: 'hidden', backgroundColor: t.navy }}>
            <DeepWater />
            <View style={{ padding: space.xl, gap: space.md }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                <Logo size={36} />
                <Wordmark color={t.onNavy} />
              </View>
              <Text style={[type.title, { color: t.onNavy, fontSize: 24, lineHeight: 30 }]}>Your water tank, looked after.</Text>
              <Text style={[type.body, { color: t.onNavy2 }]}>Live level, automatic filling and alerts from the AquaGuard unit on your tank.</Text>
            </View>
          </View>
          {children}
          <Muted style={{ textAlign: 'center' }}>{`AquaGuard app ${APP_VERSION}`}</Muted>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function DemoButton({ onDemo }: { onDemo: () => void }) {
  return (
    <Card title="Just looking?">
      <Button label="Open the demo with sample data" onPress={onDemo} />
      <Muted>A simulated tank you can explore and operate. Nothing is sent anywhere and no unit is needed.</Muted>
    </Card>
  );
}

function NotConfigured({ onDemo }: { onDemo: () => void }) {
  return (
    <Welcome>
      <Card title="Setup needed">
        <Notice tone="warn" text="Firebase is not configured for this build" />
        <Muted>
          Copy mobile/.env.example to mobile/.env, paste the values from your Firebase project (Project settings → Your apps → Web app), then restart with "npx expo start -c". Full steps are in docs/firebase-setup.md.
        </Muted>
      </Card>
      <DemoButton onDemo={onDemo} />
    </Welcome>
  );
}

function SignIn({ onDemo }: { onDemo: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await signInWithEmailAndPassword(fb().auth, email.trim(), password);
    } catch (e) {
      setError(authMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Welcome>
      <Card title="Sign in">
        <Field label="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" textContentType="username" />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry textContentType="password" onSubmitEditing={submit} />
        {error ? <Notice tone="bad" text={error} /> : null}
        <Button kind="primary" label="Sign in" busy={busy} disabled={!email.trim() || !password} onPress={submit} />
        <Muted>Use the owner account you created in the Firebase console. There is no public sign-up.</Muted>
      </Card>
      <DemoButton onDemo={onDemo} />
    </Welcome>
  );
}

function PairDevice({ onPaired, onCancel }: { onPaired: (id: string) => void; onCancel?: () => void }) {
  const [text, setText] = useState('');
  const id = normalizeDeviceId(text);
  return (
    <Welcome>
      <Card title={onCancel ? 'Add another unit' : 'Connect your unit'}>
        <Field label="Device ID" value={text} onChangeText={setText} autoCapitalize="none" autoCorrect={false} placeholder="ag-1a2b3c" />
        <Muted>The Device ID is shown at the top of the unit's local dashboard and in its serial log at start-up.</Muted>
        <Button kind="primary" label="Connect" disabled={!id} onPress={() => id && onPaired(id)} />
        {onCancel ? <Button label="Cancel" onPress={onCancel} /> : <Button label="Sign out" onPress={() => signOut(fb().auth)} />}
        {onCancel ? <Muted>Each unit has its own Device ID, settings, filling times and PIN. Your account must be a member of the unit to see it.</Muted> : null}
      </Card>
    </Welcome>
  );
}

/** Whether the unit is reporting, in words, with the dot that moves while it is. */
function LinkStatus({ live, onNavy }: { live: Live; onNavy?: boolean }) {
  const t = useTheme();
  const asleep = isSleeping(live.status, live.serverNow);
  const text = live.online ? 'Live' : live.loading ? 'Connecting' : asleep ? 'Asleep' : 'Offline';
  const color = onNavy ? toneOnNavy(live.online ? 'ok' : 'muted') : live.online ? t.ok : t.ink2;
  return (
    <View accessible accessibilityLabel={`Unit ${text}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
      <LiveDot live={live.online} color={color} />
      <Text style={[type.label, { color: onNavy ? t.onNavy : t.ink }]}>{text}</Text>
    </View>
  );
}

type UnitActions = {
  units: SavedUnit[];
  onSwitch: (id: string) => void;
  onAdd: () => void;
  onRemove: (id: string) => void;
  onName: (id: string, name: string) => void;
};

function Main({ user, deviceId, unitActions, onExitDemo }: { user: Who; deviceId: string; unitActions?: UnitActions; onExitDemo?: () => void }) {
  const t = useTheme();
  const { wide } = useLayout();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>('Dashboard');
  const [settingsView, setSettingsView] = useState<SettingsView>('device');
  const [unitsOpen, setUnitsOpen] = useState(false);
  const [slim, setSlim] = useState(false); // sidebar folded to icons
  const live = useDevice(deviceId);
  const saved = unitActions?.units.find((u) => u.id === deviceId);
  // Until the unit reports, show the name saved from last time.
  const name = live.status?.tankName ?? (saved ? unitLabel(saved) : 'AquaGuard');

  // Keep the saved name in step with what the unit reports.
  const reportedId = live.status?.deviceId;
  const reportedName = live.status?.tankName;
  const onName = unitActions?.onName;
  useEffect(() => {
    if (onName && reportedName && reportedId === deviceId) onName(deviceId, reportedName);
  }, [onName, reportedName, reportedId, deviceId]);

  const alerting = live.online && ((live.status?.faults ?? []).length > 0 || (live.status?.warnings ?? []).length > 0);
  const go = (to: Tab) => {
    if (to === 'Settings') setSettingsView('device');
    setTab(to);
  };

  const unitButton = (onNavy: boolean) => {
    const title = (
      <Text style={[type.title, { color: onNavy ? t.onNavy : t.ink, flexShrink: 1 }]} numberOfLines={1}>
        {name}
      </Text>
    );
    if (!unitActions) return <View style={{ flex: 1, minHeight: TOUCH, justifyContent: 'center' }}>{title}</View>;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name}. Switch or add a unit`}
        onPress={() => setUnitsOpen(true)}
        style={({ pressed }) => ({ flex: 1, minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: 6, opacity: pressed ? 0.7 : 1 })}
      >
        {title}
        <View style={{ transform: [{ rotate: '90deg' }] }}>
          <Icon name="chevron" color={onNavy ? t.onNavy2 : t.ink2} size={16} />
        </View>
      </Pressable>
    );
  };

  const banners = (
    <>
      {onExitDemo ? <Notice tone="info" text="Demo: a simulated tank, running faster than real life" action={<LinkText label="Exit" onPress={onExitDemo} />} /> : null}
      {!onExitDemo && !live.connected && !live.loading ? (
        <Notice tone="warn" text="No connection to the cloud. What you see is the last report; live monitoring and control are unavailable until the connection returns." />
      ) : null}
      {live.error ? <Notice tone="bad" text={live.error} /> : null}
    </>
  );
  const hasBanner = Boolean(onExitDemo || live.error || (!live.connected && !live.loading));

  const screens = (
    <ToastHost>
      {tab === 'Dashboard' ? <Dashboard deviceId={deviceId} live={live} go={go} /> : null}
      {tab === 'Analytics' ? <Analytics deviceId={deviceId} live={live} /> : null}
      {tab === 'Automation' ? (
        <Automation
          deviceId={deviceId}
          live={live}
          onOpenSettings={() => {
            setSettingsView('unit');
            setTab('Settings');
          }}
        />
      ) : null}
      {tab === 'Activity' ? <Activity deviceId={deviceId} live={live} /> : null}
      {tab === 'Settings' ? (
        <Settings
          deviceId={deviceId}
          live={live}
          view={settingsView}
          onView={setSettingsView}
          account={{ email: user.email, unitCount: unitActions?.units.length ?? 0, onOpenUnits: () => setUnitsOpen(true), onExitDemo }}
        />
      ) : null}
    </ToastHost>
  );

  const switcher = unitActions ? (
    <UnitSwitcher
      visible={unitsOpen}
      units={unitActions.units}
      currentId={deviceId}
      onClose={() => setUnitsOpen(false)}
      onSwitch={(id) => {
        setUnitsOpen(false);
        unitActions.onSwitch(id);
      }}
      onAdd={() => {
        setUnitsOpen(false);
        unitActions.onAdd();
      }}
      onRemove={unitActions.onRemove}
    />
  ) : null;

  if (wide) {
    return (
      <View style={{ flex: 1, flexDirection: 'row' }}>
        <View style={{ width: slim ? 76 : 232, backgroundColor: t.navy, paddingVertical: space.lg, paddingHorizontal: space.md, gap: space.xs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 44, paddingHorizontal: slim ? 8 : 6, marginBottom: space.lg }}>
            <Logo size={34} />
            {slim ? null : <Wordmark color={t.onNavy} />}
          </View>
          <View accessibilityRole="tablist" style={{ gap: space.xs }}>
            {TABS.map((item) => {
              const on = item === tab;
              return (
                <Pressable
                  key={item}
                  accessibilityRole="tab"
                  accessibilityLabel={item}
                  accessibilityState={{ selected: on }}
                  onPress={() => setTab(item)}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: space.md,
                    height: 46,
                    paddingHorizontal: 14,
                    borderRadius: radius.md,
                    backgroundColor: on ? 'rgba(255,255,255,0.12)' : pressed ? 'rgba(255,255,255,0.06)' : 'transparent',
                  })}
                >
                  <Icon name={TAB_ICONS[item]} color={on ? t.cyan : t.onNavy2} />
                  {slim ? null : <Text style={[type.label, { color: on ? t.onNavy : t.onNavy2, fontSize: 15, flex: 1 }]}>{item}</Text>}
                  {item === 'Activity' && alerting ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: toneOnNavy('warn') }} /> : null}
                </Pressable>
              );
            })}
          </View>
          <View style={{ flex: 1 }} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={slim ? 'Widen the sidebar' : 'Fold the sidebar'}
            onPress={() => setSlim(!slim)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, height: 46, paddingHorizontal: 14 }}
          >
            <Icon name="menu" color={t.onNavy2} />
            {slim ? null : <Text style={[type.label, { color: t.onNavy2 }]}>Fold</Text>}
          </Pressable>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingHorizontal: space.xxl, height: 64, borderBottomWidth: 1, borderBottomColor: t.line, backgroundColor: t.card }}>
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: space.md, minWidth: 0 }}>
              <Text accessibilityRole="header" style={[type.title, { color: t.ink }]}>
                {tab}
              </Text>
            </View>
            <View style={{ maxWidth: 320, flexDirection: 'row' }}>{unitButton(false)}</View>
            {live.status?.updatedAt && !live.online ? <Muted>{`Last report ${formatAgo(live.serverNow - live.status.updatedAt)}`}</Muted> : null}
            <LinkStatus live={live} />
          </View>
          {hasBanner ? <View style={{ paddingHorizontal: space.xxl, paddingTop: space.md, gap: space.sm }}>{banners}</View> : null}
          <View style={{ flex: 1 }}>{screens}</View>
        </View>
        {switcher}
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: space.lg, height: 52, flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <Logo size={30} />
        {unitButton(false)}
        <LinkStatus live={live} />
      </View>
      {hasBanner ? <View style={{ paddingHorizontal: space.lg, paddingBottom: space.sm, gap: space.sm }}>{banners}</View> : null}
      <View style={{ flex: 1 }}>{screens}</View>
      {switcher}

      <View
        accessibilityRole="tablist"
        style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: t.line, backgroundColor: t.card, paddingBottom: insets.bottom, paddingHorizontal: space.xs }}
      >
        {TABS.map((item) => {
          const on = item === tab;
          return (
            <Pressable
              key={item}
              accessibilityRole="tab"
              accessibilityLabel={item}
              accessibilityState={{ selected: on }}
              onPress={() => setTab(item)}
              style={{ flex: 1, minHeight: 60, gap: 3, alignItems: 'center', justifyContent: 'center' }}
            >
              <View style={{ width: 52, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.infoWash : 'transparent' }}>
                <Icon name={TAB_ICONS[item]} color={on ? t.accent : t.ink2} />
                {item === 'Activity' && alerting ? <View style={{ position: 'absolute', top: 2, right: 10, width: 9, height: 9, borderRadius: 5, backgroundColor: t.warn, borderWidth: 1.5, borderColor: t.card }} /> : null}
              </View>
              <Text style={{ color: on ? t.accent : t.ink2, fontSize: 11, lineHeight: 14, fontWeight: on ? '700' : '500' }} numberOfLines={1}>
                {TAB_SHORT[item]}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function LinkText({ label, onPress }: { label: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={12}>
      <Text style={[type.label, { color: t.info, textDecorationLine: 'underline' }]}>{label}</Text>
    </Pressable>
  );
}

function Root({ onDemo }: { onDemo: () => void }) {
  const t = useTheme();
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [units, setUnits] = useState<SavedUnit[] | undefined>(undefined);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  useEffect(() => onAuthStateChanged(fb().auth, setUser), []);

  // Load the saved list. A phone that used an earlier app version has only
  // the single Device ID, so that one is carried into the list.
  useEffect(() => {
    Promise.all([AsyncStorage.getItem(UNITS_KEY), AsyncStorage.getItem(DEVICE_KEY)])
      .then(([rawUnits, rawCurrent]) => {
        let list = parseSavedUnits(rawUnits);
        const last = rawCurrent ? normalizeDeviceId(rawCurrent) : null;
        if (last) list = upsertUnit(list, last);
        const current = last && list.some((u) => u.id === last) ? last : (list[0]?.id ?? null);
        setUnits(list);
        setDeviceId(current);
      })
      .catch(() => setUnits([]));
  }, []);

  useEffect(() => {
    if (units) AsyncStorage.setItem(UNITS_KEY, JSON.stringify(units)).catch(() => {});
  }, [units]);

  const show = useCallback((id: string | null) => {
    rememberPin(null); // each unit has its own settings PIN
    setDeviceId(id);
    (id ? AsyncStorage.setItem(DEVICE_KEY, id) : AsyncStorage.removeItem(DEVICE_KEY)).catch(() => {});
  }, []);

  const onName = useCallback((id: string, name: string) => setUnits((list) => (list ? upsertUnit(list, id, name) : list)), []);

  if (user === undefined || units === undefined) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={t.accent} size="large" />
      </View>
    );
  }
  if (!user) return <SignIn onDemo={onDemo} />;
  if (!deviceId || adding) {
    return (
      <PairDevice
        onCancel={deviceId ? () => setAdding(false) : undefined}
        onPaired={(id) => {
          setUnits(upsertUnit(units, id));
          show(id);
          setAdding(false);
        }}
      />
    );
  }
  return (
    <Main
      key={deviceId} // a fresh screen per unit: no settings form carried across
      user={user}
      deviceId={deviceId}
      unitActions={{
        units,
        onSwitch: show,
        onAdd: () => setAdding(true),
        onName,
        onRemove: (id) => {
          const rest = removeUnit(units, id);
          setUnits(rest);
          if (id === deviceId) show(rest[0]?.id ?? null);
        },
      }}
    />
  );
}

export default function App() {
  const [demo, setDemo] = useState(false);
  const enterDemo = () => {
    startDemo();
    setDemo(true);
  };
  const exitDemo = () => {
    setDemo(false);
    stopDemo();
  };
  return (
    <SafeAreaProvider>
      <Shell>
        {demo ? (
          <Main user={{ email: 'demo' }} deviceId={DEMO_DEVICE_ID} onExitDemo={exitDemo} />
        ) : firebaseConfigured ? (
          <Root onDemo={enterDemo} />
        ) : (
          <NotConfigured onDemo={enterDemo} />
        )}
      </Shell>
    </SafeAreaProvider>
  );
}
