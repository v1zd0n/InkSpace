import { ignoresOffer, isPolite, readEvent, type RoomEvent } from '@ssb/collab';

import type { RoomChannel } from './roomChannel';

/**
 * Direct connections between the browsers of a room (WebRTC, a connection to each other person):
 * a data channel for what someone is doing right now – no server in between, so 15 messages a
 * second cost nothing – and the voice while people are in the voice chat. Setting a connection
 * up goes over the room's channel (`rtc` events to one person), with perfect negotiation, so
 * both sides may start at once.
 */

type RtcEvent = Extract<RoomEvent, { t: 'rtc' }>;

export interface MeshOptions {
  me: string;
  channel: RoomChannel;
  iceServers: RTCIceServer[];
  /** An event that came over a direct connection, checked. */
  onData(from: string, event: RoomEvent): void;
  /** Someone's voice arrived (or went: null). */
  onVoice(from: string, stream: MediaStream | null): void;
  /** A connection's state changed (connected, failed …). */
  onState?(from: string, state: RTCPeerConnectionState): void;
  /** Tests give a stand-in. */
  createConnection?: (config: RTCConfiguration) => RTCPeerConnection;
}

interface Peer {
  connection: RTCPeerConnection;
  data: RTCDataChannel;
  polite: boolean;
  makingOffer: boolean;
  ignoreOffer: boolean;
  settingRemoteAnswer: boolean;
  senders: RTCRtpSender[];
}

/** The public STUN servers, and a TURN server when `.env` names one (strict networks need it). */
export function iceServers(env: Record<string, string | boolean | undefined>): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] },
  ];
  const turn = typeof env.VITE_TURN_URLS === 'string' ? env.VITE_TURN_URLS.trim() : '';
  if (turn) {
    servers.push({
      urls: turn.split(',').map((url) => url.trim()),
      username: typeof env.VITE_TURN_USERNAME === 'string' ? env.VITE_TURN_USERNAME : undefined,
      credential:
        typeof env.VITE_TURN_CREDENTIAL === 'string' ? env.VITE_TURN_CREDENTIAL : undefined,
    });
  }
  return servers;
}

export class Mesh {
  private readonly peers = new Map<string, Peer>();
  private microphone: MediaStream | null = null;
  private readonly stopListening: () => void;

  constructor(private readonly options: MeshOptions) {
    this.stopListening = options.channel.onEvent((event, from) => {
      if (event.t === 'rtc' && event.to === options.me) void this.signal(from, event);
    });
  }

  /** The people here now: a connection to each new one, none to who left. */
  update(here: readonly string[]): void {
    for (const id of here) if (id !== this.options.me && !this.peers.has(id)) this.connect(id);
    for (const id of [...this.peers.keys()]) if (!here.includes(id)) this.disconnect(id);
  }

  /** Sends to everyone over the direct connections; gives who it reached. */
  sendData(event: RoomEvent): string[] {
    const reached: string[] = [];
    const text = JSON.stringify(event);
    for (const [id, peer] of this.peers) {
      if (peer.data.readyState !== 'open') continue;
      try {
        peer.data.send(text);
        reached.push(id);
      } catch {
        // Not open after all: the room's channel carries it.
      }
    }
    return reached;
  }

  /** Who is connected directly now. */
  connected(): string[] {
    return [...this.peers].filter(([, peer]) => peer.data.readyState === 'open').map(([id]) => id);
  }

  /** The voice chat: the microphone's sound to everyone (null: no more). */
  setMicrophone(stream: MediaStream | null): void {
    this.microphone = stream;
    for (const peer of this.peers.values()) this.attachMicrophone(peer);
  }

  close(): void {
    this.stopListening();
    for (const id of [...this.peers.keys()]) this.disconnect(id);
  }

  private send(to: string, event: Omit<RtcEvent, 't' | 'to'>): void {
    this.options.channel.send({ t: 'rtc', to, ...event });
  }

  private attachMicrophone(peer: Peer): void {
    for (const sender of peer.senders) peer.connection.removeTrack(sender);
    peer.senders = [];
    const stream = this.microphone;
    if (!stream) return;
    for (const track of stream.getAudioTracks()) {
      peer.senders.push(peer.connection.addTrack(track, stream));
    }
  }

  private connect(id: string): void {
    const create =
      this.options.createConnection ??
      ((config: RTCConfiguration) => new RTCPeerConnection(config));
    const connection = create({ iceServers: this.options.iceServers });
    // The same channel on both sides, without negotiating it in-band.
    const data = connection.createDataChannel('live', { negotiated: true, id: 0 });
    const peer: Peer = {
      connection,
      data,
      polite: isPolite(this.options.me, id),
      makingOffer: false,
      ignoreOffer: false,
      settingRemoteAnswer: false,
      senders: [],
    };
    this.peers.set(id, peer);

    data.onmessage = (message) => {
      let raw: unknown;
      try {
        raw = JSON.parse(String(message.data));
      } catch {
        return;
      }
      const event = readEvent(raw);
      if (event) this.options.onData(id, event);
    };
    connection.onnegotiationneeded = async () => {
      try {
        peer.makingOffer = true;
        await connection.setLocalDescription();
        if (connection.localDescription) {
          this.send(id, {
            description: connection.localDescription.toJSON() as RtcEvent['description'],
          });
        }
      } catch {
        // The next negotiation tries again.
      } finally {
        peer.makingOffer = false;
      }
    };
    connection.onicecandidate = ({ candidate }) => {
      this.send(id, {
        candidate: candidate ? (candidate.toJSON() as RtcEvent['candidate']) : null,
      });
    };
    connection.ontrack = ({ streams }) => {
      const stream = streams[0];
      if (stream) this.options.onVoice(id, stream);
    };
    connection.onconnectionstatechange = () => {
      this.options.onState?.(id, connection.connectionState);
    };
    this.attachMicrophone(peer);
  }

  private disconnect(id: string): void {
    const peer = this.peers.get(id);
    if (!peer) return;
    this.peers.delete(id);
    peer.data.close();
    peer.connection.close();
    this.options.onVoice(id, null);
  }

  private async signal(from: string, event: RtcEvent): Promise<void> {
    if (!this.peers.has(from)) this.connect(from);
    const peer = this.peers.get(from);
    if (!peer) return;
    const { connection } = peer;
    try {
      if (event.description) {
        const description = event.description as RTCSessionDescriptionInit;
        peer.ignoreOffer = ignoresOffer({
          type: description.type,
          polite: peer.polite,
          makingOffer: peer.makingOffer,
          signalingState: connection.signalingState,
          settingRemoteAnswer: peer.settingRemoteAnswer,
        });
        if (peer.ignoreOffer) return;
        peer.settingRemoteAnswer = description.type === 'answer';
        await connection.setRemoteDescription(description);
        peer.settingRemoteAnswer = false;
        if (description.type === 'offer') {
          await connection.setLocalDescription();
          if (connection.localDescription) {
            this.send(from, {
              description: connection.localDescription.toJSON() as RtcEvent['description'],
            });
          }
        }
      } else if (event.candidate !== undefined) {
        try {
          await connection.addIceCandidate(event.candidate ?? undefined);
        } catch (error) {
          if (!peer.ignoreOffer) throw error;
        }
      }
    } catch {
      // A broken step of the set-up: the connection stays as it is, and the channel carries.
    }
  }
}
