import { useEffect, useState } from 'react';
import type { ReplyFor } from '@/types/events';
import type { ClientPayload } from '@/types/payloads';
import { connect, send } from './socket';

type ReadEvent = 'profile:get' | 'leaderboard:get';

/**
 * Asks the server once per distinct payload, and again whenever `version`
 * changes. Null while waiting, and while there is nothing to ask (`payload` null).
 */
export function useServerData<E extends ReadEvent>(
  event: E,
  payload: ClientPayload<E> | null,
  version: unknown = 0,
): ReplyFor<E> | null {
  const request = payload === null ? null : JSON.stringify([event, payload, version]);
  const [answer, setAnswer] = useState<{ request: string; reply: ReplyFor<E> } | null>(null);

  useEffect(() => {
    if (request === null) return;
    let current = true;
    void (async () => {
      await connect();
      const [, body] = JSON.parse(request) as [E, ClientPayload<E>];
      const reply = await send(event, body);
      if (current) setAnswer({ request, reply });
    })();
    return () => {
      current = false;
    };
  }, [event, request]);

  // A stale answer to an earlier request counts as still waiting.
  return answer?.request === request ? answer.reply : null;
}
