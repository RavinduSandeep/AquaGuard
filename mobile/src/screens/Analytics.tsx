// Analytics: the recorded level, and what can honestly be worked out from it.
// Every figure comes from the unit's own 5-minute samples. Nothing is filled
// in when samples are missing.
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { useHistory, type Live } from '../data';
import { LevelChart } from '../LevelChart';
import { drainRate, fillsFrom, formatDuration, formatHourSpan, levelIsCurrent, peakHour, summarize, usageByDay } from '../logic';
import { Card, Empty, Muted, Notice, Page, radius, Row, Segmented, Skeleton, space, Stat, TextLink, type, useLayout, useTheme } from '../ui';

const RANGES = [
  { value: 24, label: 'Day', name: 'last 24 hours' },
  { value: 168, label: 'Week', name: 'last 7 days' },
  { value: 720, label: 'Month', name: 'last 30 days' },
];

const dayLabel = (ms: number) => new Date(ms).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const stamp = (ms: number) => new Date(ms).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function Analytics({ deviceId, live }: { deviceId: string; live: Live }) {
  const t = useTheme();
  const { wide } = useLayout();
  const [hours, setHours] = useState(24);
  const [table, setTable] = useState(false);
  const { points, loading, error, reload } = useHistory(deviceId, hours);
  const cfg = live.config;
  const range = RANGES.find((r) => r.value === hours)!;
  const capacity = typeof cfg?.usableCapacityLitres === 'number' ? cfg.usableCapacityLitres : undefined;
  const offset = typeof cfg?.utcOffsetMinutes === 'number' ? cfg.utcOffsetMinutes : -new Date().getTimezoneOffset();
  const start = typeof cfg?.startFillPercent === 'number' ? cfg.startFillPercent : undefined;

  const stats = useMemo(() => summarize(points), [points]);
  const days = useMemo(() => usageByDay(points, offset), [points, offset]);
  const fills = useMemo(() => fillsFrom(points).reverse(), [points]);
  const peak = useMemo(() => peakHour(points, offset), [points, offset]);
  const rate = useMemo(() => drainRate(points, Date.now() - 6 * 3_600_000), [points]);

  const litres = (percent: number) => (capacity ? `${Math.round((percent / 100) * capacity).toLocaleString()} L` : `${percent.toFixed(1)}%`);
  const used = days.reduce((sum, d) => sum + d.percent, 0);
  // The first and last day in a period are usually part days.
  const fullDays = days.length > 2 ? days.slice(1, -1) : [];
  const average = fullDays.length ? fullDays.reduce((sum, d) => sum + d.percent, 0) / fullDays.length : null;
  const most = Math.max(1, ...days.map((d) => d.percent));

  const level = live.status?.level?.percent;
  const canEstimate = levelIsCurrent(live.status, live.online) && !live.status?.valve.commanded && rate !== null && start !== undefined && level !== undefined && level > start;
  const hoursLeft = canEstimate ? (level! - start!) / rate! : null;

  // Samples view: roughly one row per hour, newest first.
  const step = Math.max(1, Math.round(points.length / (hours > 48 ? 56 : 24)));
  const rows = points.filter((_, i) => (points.length - 1 - i) % step === 0).reverse();

  const chart = (
    <Card title={`Tank level, ${range.name}`} action={<TextLink icon="refresh" label={loading ? 'Loading' : 'Refresh'} disabled={loading} onPress={reload} />}>
      {loading && !points.length ? (
        <Skeleton height={262} />
      ) : (
        <LevelChart points={points} hours={hours} now={Date.now()} startPercent={start} stopPercent={typeof cfg?.stopFillPercent === 'number' ? cfg.stopFillPercent : undefined} />
      )}
      {error ? <Notice tone="bad" text={`Could not load the history: ${error}`} /> : null}
      <Muted>Touch and drag on the chart to read a sample. Gaps mean the unit was offline or had no trusted reading.</Muted>
    </Card>
  );

  const summary = stats ? (
    <Card title="In this period">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.lg }}>
        <Stat label="Water used" value={litres(used)} sub="estimate" />
        <Stat label="Average a day" value={average !== null ? litres(average) : 'Not yet'} sub={average !== null ? `over ${fullDays.length} full day${fullDays.length === 1 ? '' : 's'}` : 'needs a full day of samples'} />
        <Stat label="Refills" value={String(fills.length)} />
        <Stat label="Lowest / highest" value={`${stats.min.p.toFixed(0)}% / ${stats.max.p.toFixed(0)}%`} />
      </View>
      {peak && peak.share >= 0.1 ? <Row label="Most water is used" value={`${formatHourSpan(peak.hour)} (${Math.round(peak.share * 100)}% of the use)`} /> : null}
      {hoursLeft !== null ? (
        <Row label={`Reaches the start level (${start}%) in about`} value={formatDuration(hoursLeft * 3600)} />
      ) : null}
      <Muted>
        Worked out from the fall of the level while the valve is closed. The unit has no flow sensor, so water used during a refill is not counted{hoursLeft !== null ? ', and the time to the start level assumes the last 6 hours repeat' : ''}.
      </Muted>
    </Card>
  ) : null;

  const daily = days.length ? (
    <Card title="Water used each day">
      {days.map((d, i) => (
        <View key={d.dayStart} style={{ gap: 4 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.sm }}>
            <Text style={[type.small, { color: t.ink2 }]}>
              {dayLabel(d.dayStart + 12 * 3_600_000)}
              {i === days.length - 1 ? ' · so far' : ''}
            </Text>
            <Text style={[type.label, { color: t.ink, fontVariant: ['tabular-nums'] }]}>{litres(d.percent)}</Text>
          </View>
          <View style={{ height: 8, borderRadius: radius.pill, backgroundColor: t.sunken }}>
            <View style={{ height: 8, borderRadius: radius.pill, backgroundColor: t.water, width: `${Math.max(d.percent > 0 ? 2 : 0, (d.percent / most) * 100)}%` }} />
          </View>
        </View>
      ))}
    </Card>
  ) : null;

  const refills = (
    <Card title="Refills">
      {fills.length ? (
        fills.slice(0, 20).map((f) => (
          <View key={f.start} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, borderTopWidth: 1, borderTopColor: t.line, paddingTop: space.sm }}>
            <View style={{ flex: 1 }}>
              <Text style={[type.label, { color: t.ink, fontVariant: ['tabular-nums'] }]}>{`${f.from.toFixed(0)}% to ${f.to.toFixed(0)}%${f.running ? ' · still open' : ''}`}</Text>
              <Muted>{stamp(f.start)}</Muted>
            </View>
            <Text style={[type.small, { color: t.ink2, fontVariant: ['tabular-nums'] }]}>{formatDuration((f.end - f.start) / 1000)}</Text>
          </View>
        ))
      ) : (
        <Muted>The valve was not commanded open in this period.</Muted>
      )}
      {fills.length > 20 ? <Muted>{`Showing the latest 20 of ${fills.length}.`}</Muted> : null}
    </Card>
  );

  const samples = (
    <Card title="Samples" action={<TextLink icon={null} label={table ? 'Hide' : 'Show'} onPress={() => setTable(!table)} />}>
      {table ? (
        rows.map((p) => <Row key={p.t} label={stamp(p.t)} value={`${p.p.toFixed(1)}%${p.v ? ' · valve open' : ''}`} />)
      ) : (
        <Muted>The recorded values as a list, about one row an hour. One sample every 5 minutes is kept for 30 days.</Muted>
      )}
    </Card>
  );

  const nothing = !loading && !points.length && !error;

  return (
    <Page maxWidth={1180}>
      <View style={{ maxWidth: 420, width: '100%' }}>
        <Segmented label="Period" options={RANGES} value={hours} onChange={setHours} />
      </View>
      {nothing ? (
        <Card>
          <Empty icon="chart" title="No samples in this period" text="The unit records the level every 5 minutes while it is online. Samples appear here once it has reported." />
        </Card>
      ) : wide ? (
        <View style={{ flexDirection: 'row', gap: space.lg, alignItems: 'flex-start' }}>
          <View style={{ flex: 1.4, gap: space.lg, minWidth: 0 }}>
            {chart}
            {summary}
            {samples}
          </View>
          <View style={{ flex: 1, gap: space.lg, minWidth: 0 }}>
            {daily}
            {refills}
          </View>
        </View>
      ) : (
        <>
          {chart}
          {summary}
          {daily}
          {refills}
          {samples}
        </>
      )}
    </Page>
  );
}
