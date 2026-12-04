import type { VoiceLanguage } from '@ssb/voice';

import { apiUrl } from '../../api/client';
import { useEditorStore } from '../editorStore';

let context: AudioContext | undefined;

/** Unlock the audio output while the user is still clicking the conversation button. */
export function unlockSnailAudio(): void {
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') void context.resume().catch(() => undefined);
  } catch {
    // The browser voice can still speak without Web Audio.
  }
}

export function speakWithElevenLabs(
  text: string,
  language: VoiceLanguage,
  settled: (ok: boolean) => void,
): () => void {
  const projectId = useEditorStore.getState().projectId;
  const local = import.meta.env.DEV && import.meta.env.VITE_REAL_API !== 'true';
  const url = local
    ? '/__assistant/speech'
    : projectId && apiUrl(`/projects/${encodeURIComponent(projectId)}/assistant/speech`);
  const controller = new AbortController();
  let source: AudioBufferSourceNode | undefined;
  const finish = (ok: boolean) => {
    if (!controller.signal.aborted) settled(ok);
  };
  void Promise.resolve()
    .then(async () => {
      if (!url || !context) return finish(false);
      const audio = context;
      if (audio.state === 'suspended') {
        let timeout: ReturnType<typeof setTimeout> | undefined;
        try {
          await Promise.race([
            audio.resume(),
            new Promise<void>((resolve) => {
              timeout = setTimeout(resolve, 800);
            }),
          ]);
        } finally {
          clearTimeout(timeout);
        }
      }
      if (audio.state !== 'running' || controller.signal.aborted) return finish(false);
      const response = await fetch(url, {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text, language }),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(22_000)]),
      });
      if (!response.ok || !response.headers.get('content-type')?.startsWith('audio/'))
        return finish(false);
      const buffer = await audio.decodeAudioData(await response.arrayBuffer());
      if (controller.signal.aborted) return;
      source = audio.createBufferSource();
      source.buffer = buffer;
      source.connect(audio.destination);
      source.onended = () => {
        source?.disconnect();
        source = undefined;
        finish(true);
      };
      source.start();
    })
    .catch(() => finish(false));
  return () => {
    controller.abort();
    if (source) {
      source.onended = null;
      source.stop();
      source.disconnect();
      source = undefined;
    }
  };
}
