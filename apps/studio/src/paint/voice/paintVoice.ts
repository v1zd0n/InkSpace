import { useVoiceStore } from '../../editor/voice/voiceStore';
import { usePaintBridge } from '../drawings/paintBridge';
import { paintCommandFromWords } from './paintCommands';

/**
 * A phrase heard while the paint mode is open: a short paint command ("червено", "по-дебело",
 * "пауза") is run at once, here, instead of going to the assistant. True when one was run.
 */
export function runPaintVoice(alternatives: readonly string[]): boolean {
  const { runPaintCommand, drawingInProgress } = usePaintBridge.getState();
  if (!runPaintCommand || drawingInProgress) return false;
  for (const words of alternatives) {
    const command = paintCommandFromWords(words);
    if (!command) continue;
    // The command says itself; the voice's panel shows what was heard and done.
    const reply = runPaintCommand(command);
    useVoiceStore.setState({ heard: words, interim: '', problem: null, reply });
    return true;
  }
  return false;
}
