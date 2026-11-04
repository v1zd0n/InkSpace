/** At most four people draw in a room (the free plan's Realtime limits, and a full voice chat). */
export const maxPeople = 4;

/**
 * The colours of the people of a room, in the order they came (the same as the database's
 * `room_color`): distinct, readable on the paper, and always shown with the person's name too.
 */
export const roomColors = [
  '#d9412f',
  '#1d6fb8',
  '#2a8a4a',
  '#8a3fb8',
  '#b86a00',
  '#00838f',
] as const;

export interface RoomPerson {
  id: string;
  role: 'owner' | 'guest';
  /** When they came in (ISO), or null while only invited. */
  joinedAt: string | null;
}

/**
 * The order of the layers of the painting, bottom first: the owner's, then each guest's in the
 * order they came. Everyone stacks them the same way.
 */
export function layerOrder(people: readonly RoomPerson[]): string[] {
  return [...people]
    .filter((person) => person.role === 'owner' || person.joinedAt !== null)
    .sort((a, b) => {
      if (a.role !== b.role) return a.role === 'owner' ? -1 : 1;
      return (a.joinedAt ?? '').localeCompare(b.joinedAt ?? '') || a.id.localeCompare(b.id);
    })
    .map((person) => person.id);
}

/** Whether two browsers' WebRTC connection treats this side as the polite one (perfect negotiation). */
export function isPolite(me: string, other: string): boolean {
  return me < other;
}

/**
 * Perfect negotiation: whether to ignore a description that arrives. Both sides may offer at
 * once; the impolite side keeps its own offer, the polite side takes the other's.
 */
export function ignoresOffer(options: {
  type: 'offer' | 'answer' | 'pranswer' | 'rollback';
  polite: boolean;
  makingOffer: boolean;
  /** The connection's `signalingState`. */
  signalingState: string;
  settingRemoteAnswer: boolean;
}): boolean {
  const ready =
    !options.makingOffer && (options.signalingState === 'stable' || options.settingRemoteAnswer);
  const collision = options.type === 'offer' && !ready;
  return !options.polite && collision;
}
