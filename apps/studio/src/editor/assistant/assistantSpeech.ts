import { speak, stopSpeaking } from '@ssb/voice';
import { useEffect, useRef } from 'react';

import { useVoiceStore } from '../voice/voiceStore';
import { speakInCloud } from '../voice/cloudSpeech';
import { messageContent, type AssistantMessage } from './proposal';

let generation = 0;
let stopCloud: (() => void) | undefined;

/** Stop before opening the microphone; recognition must not hear the snail's own answer. */
export function stopAssistantSpeech(): void {
  generation++;
  stopCloud?.();
  stopCloud = undefined;
  stopSpeaking();
  useVoiceStore.setState({ speaking: false });
}

export function readAssistantReply(text: string, language: string): void {
  stopAssistantSpeech();
  const current = ++generation;
  useVoiceStore.setState({ speaking: true, speechProblem: false });
  const content = text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*#`]/g, '')
    .slice(0, 4000);
  if (useVoiceStore.getState().cloudConversation) {
    stopCloud = speakInCloud(content, language === 'en' ? 'en' : 'bg', (ok) => {
      if (current === generation) useVoiceStore.setState({ speaking: false, speechProblem: !ok });
    });
    return;
  }
  const spoken = speak(content, {
    language: language === 'en' ? 'en' : 'bg',
    voiceURI: useVoiceStore.getState().voiceURI,
    onEnd: () => {
      if (current === generation) useVoiceStore.setState({ speaking: false });
    },
  });
  if (!spoken) useVoiceStore.setState({ speaking: false, speechProblem: true });
}

/** Read a newly finished answer once, and keep old answers silent when chat is reopened. */
export function useAssistantSpeech(
  message: AssistantMessage | undefined,
  ready: boolean,
  language: string,
): void {
  const read = useRef(message?.id);
  useEffect(() => {
    if (!ready || !message || message.role !== 'assistant' || read.current === message.id) return;
    read.current = message.id;
    const text = messageContent(message).text;
    if (text && useVoiceStore.getState().speakBack) readAssistantReply(text, language);
  }, [message, ready, language]);
  useEffect(() => stopAssistantSpeech, []);
}
