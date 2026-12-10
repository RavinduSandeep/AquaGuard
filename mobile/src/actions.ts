// The record of requests this phone sent to a unit and what the unit answered.
// It is kept on the phone only: the cloud holds a request just until the unit
// answers it, so requests sent from another phone are not listed here. What
// the unit itself did is in its own event log.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import { demoActive } from './demo';
import { describeCommand, MAX_ACTIONS, parseActions, type ActionEntry, type DeviceConfig } from './logic';

const key = (deviceId: string) => `aquaguard.actions.${deviceId}`;
const lists = new Map<string, ActionEntry[]>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());
let seq = 0;

async function load(deviceId: string) {
  if (lists.has(deviceId)) return;
  lists.set(deviceId, []);
  if (demoActive()) return; // the demo keeps nothing on the phone
  try {
    const saved = parseActions(await AsyncStorage.getItem(key(deviceId)));
    lists.set(deviceId, [...(lists.get(deviceId) ?? []), ...saved].slice(0, MAX_ACTIONS));
    notify();
  } catch {
    // Nothing saved, or storage is unavailable: start with an empty list.
  }
}

export function recordAction(
  deviceId: string,
  command: { type: string; mode?: string; config?: DeviceConfig },
  result: { ok: boolean; reason?: string },
  sentAt: number,
) {
  const words = describeCommand(command);
  const entry: ActionEntry = { id: `a${sentAt}-${++seq}`, at: sentAt, ...words, ok: result.ok, reason: result.reason, tookMs: Date.now() - sentAt };
  const next = [entry, ...(lists.get(deviceId) ?? [])].slice(0, MAX_ACTIONS);
  lists.set(deviceId, next);
  notify();
  if (!demoActive()) AsyncStorage.setItem(key(deviceId), JSON.stringify(next)).catch(() => {});
}

export function clearActions(deviceId: string) {
  lists.set(deviceId, []);
  notify();
  if (!demoActive()) AsyncStorage.removeItem(key(deviceId)).catch(() => {});
}

/** Newest first. */
export function useActions(deviceId: string): ActionEntry[] {
  const [, bump] = useState(0);
  useEffect(() => {
    const l = () => bump((n) => n + 1);
    listeners.add(l);
    load(deviceId);
    return () => {
      listeners.delete(l);
    };
  }, [deviceId]);
  return lists.get(deviceId) ?? [];
}
