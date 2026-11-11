import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  type DrawingConnection,
  readDrawingConnection,
  recommendedDrawingModel,
} from './drawingAgent';
import { useAssistantStore } from './assistantStore';

/** Readiness is visible, so the icon library is never mistaken for a connected AI model. */
export function AssistantConnection({
  load = readDrawingConnection,
}: {
  load?: typeof readDrawingConnection;
}) {
  const { t } = useTranslation();
  const [connection, setConnection] = useState<DrawingConnection | null>(null);
  const [state, setState] = useState<DrawingConnection['state'] | 'checking' | 'service-offline'>(
    'checking',
  );
  const [attempt, setAttempt] = useState(0);
  const provider = connection?.provider === 'groq' ? 'Groq' : 'Gemini';
  const keyName = connection?.provider === 'groq' ? 'GROQ_API_KEY' : 'GEMINI_API_KEY';
  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      setState('service-offline');
      controller.abort();
    }, 5000);
    void load(controller.signal)
      .then((value) => {
        if (controller.signal.aborted) return;
        setConnection(value);
        setState(value.state);
        useAssistantStore.setState({
          localReady: value.state === 'ready' && value.provider === 'ollama',
        });
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setState('service-offline');
          useAssistantStore.setState({ localReady: false });
        }
      })
      .finally(() => window.clearTimeout(timeout));
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [load, attempt]);
  return (
    <details className="assistant-connection">
      <summary>
        {t(
          `editor.assistant.connection.${state === 'ready' && connection?.image ? (connection.image === 'configured' ? 'imageReady' : 'imageMissing') : state === 'ready' && connection?.provider !== 'ollama' ? 'cloudReady' : state}`,
          { model: connection?.model, provider },
        )}
      </summary>
      {connection?.image && <p>{t('editor.assistant.connection.imageExplanation')}</p>}
      {connection?.image === 'key-missing' && (
        <>
          <p>{t('editor.assistant.imageKeyError')}</p>
          <a href="https://aihorde.net/register" target="_blank" rel="noreferrer">
            {t('editor.assistant.connection.createKey', { provider: 'AI Horde' })}
          </a>
        </>
      )}
      <p>
        {t(
          `editor.assistant.connection.${connection?.provider === 'ollama' ? 'explanation' : 'cloudExplanation'}`,
        )}
      </p>
      {state !== 'ready' && connection?.provider !== 'ollama' && (
        <>
          <p>{t('editor.assistant.connection.cloudSetup', { provider, keyName })}</p>
          <a
            href={
              connection?.provider === 'groq'
                ? 'https://console.groq.com/keys'
                : 'https://aistudio.google.com/api-keys'
            }
            target="_blank"
            rel="noreferrer"
          >
            {t('editor.assistant.connection.createKey', { provider })}
          </a>
        </>
      )}
      {state !== 'ready' && connection?.provider === 'ollama' && (
        <>
          <p>{t('editor.assistant.connection.setup')}</p>
          <a href="https://ollama.com/download" target="_blank" rel="noreferrer">
            {t('editor.assistant.connection.download')}
          </a>
          <pre>
            <code>{`ollama pull ${connection?.model ?? recommendedDrawingModel}\npnpm dev`}</code>
          </pre>
        </>
      )}
      <p>{t('editor.assistant.connection.voiceNote')}</p>
      <button
        type="button"
        className="button button--small"
        onClick={() => {
          setState('checking');
          setAttempt((value) => value + 1);
        }}
      >
        {t('editor.assistant.connection.retry')}
      </button>
    </details>
  );
}
