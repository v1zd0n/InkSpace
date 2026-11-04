import { createHub, type Hub, type HubClient } from '../mocks/realtime/hub';
import { channelListeners, type OpenChannel } from '../rooms/roomChannel';

/**
 * Rooms' channels in memory for tests: every channel opened with the same hub is in the same
 * room (as the browsers of a room are with Realtime), and a message reaches the others at once.
 */
export function memoryChannels(hub: Hub = createHub(() => true)): OpenChannel {
  return (roomId, me) => {
    const topic = `room:${roomId}`;
    const listeners = channelListeners();
    const client: HubClient = {
      deliver(message) {
        if (message.type === 'event') listeners.event(message.event, message.from);
        else listeners.presence(message.here);
      },
    };
    if (!hub.join(topic, client, me)) return Promise.reject(new Error('Not a member of the room'));
    return Promise.resolve({
      send: (event) => hub.send(topic, client, event),
      onEvent: listeners.onEvent,
      onPresence: listeners.onPresence,
      close() {
        listeners.clear();
        hub.leave(topic, client);
      },
    });
  };
}
