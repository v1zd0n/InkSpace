import { describe, expect, it } from 'vitest';

import { createHub, type HubClient, type HubMessage } from './hub';

function client() {
  const got: HubMessage[] = [];
  const it: HubClient & { got: HubMessage[] } = { got, deliver: (message) => got.push(message) };
  return it;
}

describe('the rooms hub', () => {
  it('lets in only who may join, and tells everyone who is there', () => {
    const hub = createHub((topic, userId) => topic === 'room:1' && userId !== 'stranger');
    const ana = client();
    const boris = client();
    expect(hub.join('room:1', ana, 'ana')).toBe(true);
    expect(hub.join('room:1', boris, 'boris')).toBe(true);
    expect(hub.join('room:1', client(), 'stranger')).toBe(false);
    expect(hub.join('room:2', client(), 'ana')).toBe(false);
    expect(ana.got.at(-1)).toEqual({ type: 'presence', topic: 'room:1', here: ['ana', 'boris'] });
  });

  it('sends to everyone else of the topic, with who sent it', () => {
    const hub = createHub(() => true);
    const ana = client();
    const boris = client();
    const cveta = client();
    hub.join('room:1', ana, 'ana');
    hub.join('room:1', boris, 'boris');
    hub.join('room:2', cveta, 'cveta');
    hub.send('room:1', ana, { t: 'caption', text: 'здрасти', final: true });
    expect(boris.got.at(-1)).toEqual({
      type: 'event',
      topic: 'room:1',
      from: 'ana',
      event: { t: 'caption', text: 'здрасти', final: true },
    });
    expect(ana.got.some((message) => message.type === 'event')).toBe(false);
    expect(cveta.got.some((message) => message.type === 'event')).toBe(false);
    // Not in the topic: nothing is sent.
    hub.send('room:1', cveta, { t: 'caption', text: 'x', final: true });
    expect(boris.got.filter((message) => message.type === 'event')).toHaveLength(1);
  });

  it('says who left, one topic or all of them', () => {
    const hub = createHub(() => true);
    const ana = client();
    const boris = client();
    hub.join('room:1', ana, 'ana');
    hub.join('room:2', ana, 'ana');
    hub.join('room:1', boris, 'boris');
    hub.leave('room:1', ana);
    expect(boris.got.at(-1)).toEqual({ type: 'presence', topic: 'room:1', here: ['boris'] });
    hub.leaveAll(boris);
    hub.send('room:1', boris, { t: 'caption', text: 'x', final: true });
    expect(ana.got.filter((message) => message.type === 'event')).toHaveLength(0);
  });
});
