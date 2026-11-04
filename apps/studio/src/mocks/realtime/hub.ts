/**
 * The stand-in of Supabase Realtime's broadcast and presence for rooms: topics, the people in
 * each, and messages to everyone else of a topic. The dev server runs it behind a WebSocket
 * (`/__together`, vite.config.ts), so every browser of an e2e test shares it; unit tests use it
 * in memory. Who may join a topic, the caller decides (the stand-in Supabase knows the rooms).
 */

export type HubMessage =
  | { type: 'event'; topic: string; from: string; event: unknown }
  | { type: 'presence'; topic: string; here: string[] };

export interface HubClient {
  deliver(message: HubMessage): void;
}

export interface Hub {
  /** Joins a topic as a person; false when they may not. */
  join(topic: string, client: HubClient, userId: string): boolean;
  leave(topic: string, client: HubClient): void;
  /** Leaves every topic (the connection closed). */
  leaveAll(client: HubClient): void;
  /** To everyone else of the topic; nothing when the client is not in it. */
  send(topic: string, client: HubClient, event: unknown): void;
}

export function createHub(mayJoin: (topic: string, userId: string) => boolean): Hub {
  const topics = new Map<string, Map<HubClient, string>>();

  const presence = (topic: string) => {
    const members = topics.get(topic);
    if (!members) return;
    const here = [...new Set(members.values())].sort();
    for (const client of members.keys()) client.deliver({ type: 'presence', topic, here });
  };

  const leave = (topic: string, client: HubClient) => {
    const members = topics.get(topic);
    if (!members?.delete(client)) return;
    if (members.size === 0) topics.delete(topic);
    else presence(topic);
  };

  return {
    join(topic, client, userId) {
      if (!mayJoin(topic, userId)) return false;
      const members = topics.get(topic) ?? new Map<HubClient, string>();
      members.set(client, userId);
      topics.set(topic, members);
      presence(topic);
      return true;
    },
    leave,
    leaveAll(client) {
      for (const topic of [...topics.keys()]) leave(topic, client);
    },
    send(topic, client, event) {
      const members = topics.get(topic);
      const from = members?.get(client);
      if (!members || from === undefined) return;
      for (const [other] of members) {
        if (other !== client) other.deliver({ type: 'event', topic, from, event });
      }
    },
  };
}
