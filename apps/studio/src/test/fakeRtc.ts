/**
 * A stand-in for WebRTC in tests: connections that negotiate with offers and answers (the
 * signalling state as the browser keeps it, including both sides offering at once), and once
 * both have each other's description, a data channel that delivers and tracks that arrive.
 */

interface FakeChannel {
  readyState: RTCDataChannelState;
  onmessage: ((message: { data: string }) => void) | null;
  onopen: (() => void) | null;
  send(data: string): void;
  close(): void;
}

const registry = new Map<string, FakeConnection>();
let count = 0;

export class FakeConnection {
  readonly key = `fake-${(count += 1)}`;
  signalingState: RTCSignalingState = 'stable';
  connectionState: RTCPeerConnectionState = 'new';
  localDescription: (RTCSessionDescriptionInit & { toJSON(): RTCSessionDescriptionInit }) | null =
    null;
  onnegotiationneeded: (() => void) | null = null;
  onicecandidate: ((event: { candidate: null }) => void) | null = null;
  ontrack: ((event: { streams: MediaStream[] }) => void) | null = null;
  onconnectionstatechange: (() => void) | null = null;
  private remoteKey: string | null = null;
  private channel: FakeChannel | null = null;
  private readonly tracks: MediaStream[] = [];

  constructor() {
    registry.set(this.key, this);
  }

  private needsNegotiation() {
    queueMicrotask(() => this.onnegotiationneeded?.());
  }

  createDataChannel(): FakeChannel {
    const channel: FakeChannel = {
      readyState: 'connecting',
      onmessage: null,
      onopen: null,
      send: (data) => {
        if (channel.readyState !== 'open') throw new Error('not open');
        const other = this.remoteKey ? registry.get(this.remoteKey) : undefined;
        queueMicrotask(() => other?.channel?.onmessage?.({ data }));
      },
      close() {
        channel.readyState = 'closed';
      },
    };
    this.channel = channel;
    this.needsNegotiation();
    return channel;
  }

  addTrack(_track: MediaStreamTrack, stream: MediaStream): RTCRtpSender {
    this.tracks.push(stream);
    this.needsNegotiation();
    return { track: _track } as unknown as RTCRtpSender;
  }

  removeTrack(): void {
    this.tracks.length = 0;
    this.needsNegotiation();
  }

  async setLocalDescription(): Promise<void> {
    await Promise.resolve();
    const type: RTCSdpType = this.signalingState === 'have-remote-offer' ? 'answer' : 'offer';
    const description = { type, sdp: `${this.key}:${this.tracks.length}` };
    this.localDescription = { ...description, toJSON: () => description };
    this.signalingState = type === 'offer' ? 'have-local-offer' : 'stable';
    if (type === 'answer') this.connect();
    queueMicrotask(() => this.onicecandidate?.({ candidate: null }));
  }

  async setRemoteDescription(description: RTCSessionDescriptionInit): Promise<void> {
    await Promise.resolve();
    this.remoteKey = (description.sdp ?? '').split(':')[0] ?? null;
    if (description.type === 'offer') {
      // A polite side's own offer is rolled back by the browser.
      this.signalingState = 'have-remote-offer';
    } else {
      this.signalingState = 'stable';
      this.connect();
    }
  }

  async addIceCandidate(): Promise<void> {
    await Promise.resolve();
  }

  /** Both sides know each other: the channel opens, and the other's voice arrives. */
  private connect() {
    this.connectionState = 'connected';
    this.onconnectionstatechange?.();
    if (this.channel && this.channel.readyState === 'connecting') {
      this.channel.readyState = 'open';
      this.channel.onopen?.();
    }
    const other = this.remoteKey ? registry.get(this.remoteKey) : undefined;
    for (const stream of other?.tracks ?? []) this.ontrack?.({ streams: [stream] });
  }

  close(): void {
    this.connectionState = 'closed';
    if (this.channel) this.channel.readyState = 'closed';
    registry.delete(this.key);
  }
}

/** A connection of the stand-in, as `RTCPeerConnection` (what the mesh uses of it). */
export const fakeConnection = () => new FakeConnection() as unknown as RTCPeerConnection;
