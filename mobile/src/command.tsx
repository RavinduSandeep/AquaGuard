// Sending one request at a time to the unit and reporting what it answered.
import { useCallback, useRef, useState } from 'react';

import { sendCommand, type Command } from './data';
import { humanize } from './logic';
import { useToast } from './ui';

/**
 * `run(key, command, done)` sends a request and shows the unit's answer as a
 * message. While one request is waiting, another cannot be sent: `busy` holds
 * the key of the waiting one. Nothing on screen may change state because a
 * request was sent; only the unit's next report does that.
 */
export function useCommand(deviceId: string) {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const waiting = useRef(false);

  const run = useCallback(
    async (key: string, command: Command, done: string): Promise<boolean> => {
      if (waiting.current) return false; // a second tap before the first answer
      waiting.current = true;
      setBusy(key);
      try {
        const r = await sendCommand(deviceId, command);
        toast(r.ok ? 'ok' : 'bad', r.ok ? done : `Refused: ${humanize(r.reason)}`);
        return r.ok;
      } catch (e) {
        toast('bad', e instanceof Error ? e.message : 'Could not send the request');
        return false;
      } finally {
        waiting.current = false;
        setBusy(null);
      }
    },
    [deviceId, toast],
  );

  return { busy, run };
}
