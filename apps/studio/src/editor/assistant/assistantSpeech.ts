import { speak, stopSpeaking } from '@ssb/voice';
import { useEffect, useRef } from 'react';

import { useVoiceStore } from '../voice/voiceStore';
import { speakInCloud } from '../voice/cloudSpeech';
import { speakWithElevenLabs, unlockSnailAudio } from '../voice/elevenSpeech';
import { messageContent, type AssistantMessage } from './proposal';
import type { SiteQuestions } from './siteParts';

let generation = 0;
let stopCloud: (() => void) | undefined;

function cancelPlayback() {
  generation++;
  stopCloud?.();
  stopCloud = undefined;
  stopSpeaking();
}

/** Stop before opening the microphone; recognition must not hear the snail's own answer. */
export function stopAssistantSpeech(): void {
  cancelPlayback();
  useVoiceStore.setState({ speaking: false });
}

export function readAssistantReply(text: string, language: string): void {
  const content = text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*#`]/g, '')
    .trim()
    .slice(0, 4000);
  if (!content) return;
  cancelPlayback();
  const current = generation;
  const voice = useVoiceStore.getState();
  const lang = language === 'en' ? 'en' : 'bg';
  useVoiceStore.setState({ speaking: true, speechProblem: false });

  const finish = (ok: boolean) => {
    if (current === generation) useVoiceStore.setState({ speaking: false, speechProblem: !ok });
  };
  const native = (onError: () => void) => {
    try {
      return speak(content, {
        language: lang,
        voiceURI: voice.voiceURI,
        onEnd: () => finish(true),
        onError,
      });
    } catch {
      return false;
    }
  };
  const cloud = (fallback?: () => boolean) => {
    if (current !== generation) return;
    stopSpeaking();
    stopCloud = speakInCloud(content, lang, (ok) => {
      if (current === generation && (ok || !fallback?.())) finish(ok);
    });
  };
  const eleven = (fallback: () => void) => {
    unlockSnailAudio();
    stopCloud = speakWithElevenLabs(content, lang, (ok) => {
      if (current !== generation) return;
      if (ok) finish(true);
      else fallback();
    });
  };
  if (voice.handsFree && !voice.voiceURI) {
    eleven(() => {
      if (!native(() => cloud())) cloud();
    });
  } else if (!native(() => cloud())) {
    eleven(() => {
      if (voice.handsFree) cloud();
      else finish(false);
    });
  }
}

export function questionForSpeech(question: SiteQuestions['questions'][number]): string {
  return [
    question.text,
    ...question.options.map((option, index) => `${index + 1}. ${option}.`),
  ].join(' ');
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
    const { text, questions } = messageContent(message);
    const voice = useVoiceStore.getState();
    const first = questions?.questions[0];
    const reply = voice.handsFree && first ? questionForSpeech(first) : text;
    if (reply && voice.speakBack) readAssistantReply(reply, language);
  }, [message, ready, language]);
  useEffect(() => stopAssistantSpeech, []);
}
