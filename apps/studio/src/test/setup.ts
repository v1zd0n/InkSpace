import '@testing-library/jest-dom/vitest';

import { cleanup, configure } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, vi } from 'vitest';

import { useDisplayStore } from '../display/displayStore';
import { useAssistantStore } from '../editor/assistant/assistantStore';
import { useDescribeStore } from '../editor/describe/describeStore';
import { useDock } from '../editor/dock/dockStore';
import { useEditorPrefs } from '../editor/editorPrefs';
import { useReadAloud } from '../editor/describe/readAloud';
import { useEditorStore } from '../editor/editorStore';
import { useInbox } from '../friends/inbox';
import { useSettingsTab, useVoiceStore } from '../editor/voice/voiceStore';
import { autosaver, useSaveStatus } from '../editor/save/autosave';
import { markWhatsNewSeen } from '../help/whatsNew';
import { i18n, loadLanguage } from '../i18n';
import { channels } from '../rooms/roomChannel';
import { useRoom } from '../rooms/roomSession';
import { useSessionStore } from '../session/sessionStore';
import { usePaintBridge } from '../paint/drawings/paintBridge';
import { accessToken } from '../supabase/auth';
import { authorizedFetch } from '../supabase/authorizedFetch';
import { memoryChannels } from './memoryRooms';
import { mockDb, mockSupabase, server } from './server';
import { useTour } from '../editor/tour/tourSteps';

// findBy… and waitFor wait up to 1 s by default; whole-app renders on slow machines need longer,
// and much longer when typecheck and lint run at the same time (as in CI).
configure({ asyncUtilTimeout: 10_000 });

beforeAll(async () => {
  // Tests read English texts too (getFixedT('en')); the studio loads them only on a switch.
  await loadLanguage('en');
  // A request without a mock handler fails the test instead of reaching the network.
  server.listen({ onUnhandledFrame: 'error' });
  // Like main.tsx: requests to the API say who sends them (the Supabase session).
  vi.stubGlobal(
    'fetch',
    authorizedFetch(globalThis.fetch.bind(globalThis), accessToken, window.location.origin),
  );
});

// Rooms talk over a hub in memory (a test may put its own there).
beforeEach(() => {
  channels.open = memoryChannels();
  // "Какво ново" is read: it would stand above every page of projects (its own test shows it).
  markWhatsNewSeen();
});

afterEach(async () => {
  cleanup();
  useRoom.getState().reset();
  server.resetHandlers();
  mockDb.reset();
  mockSupabase.reset();
  useDisplayStore.getState().reset();
  window.localStorage.clear();
  window.sessionStorage.clear();
  useSessionStore.getState().reset();
  useInbox.getState().reset();
  autosaver.stop();
  useEditorStore.getState().reset();
  useDock.getState().reset();
  useEditorPrefs.getState().reset();
  useTour.setState({ step: null });
  delete document.documentElement.dataset.editorSize;
  useAssistantStore.getState().reset();
  usePaintBridge.setState({
    engine: null,
    drawings: [],
    drawingInProgress: false,
    chooseTool: null,
  });
  useDescribeStore.setState({ open: false, level: 'summary', natural: false, readOnOpen: false });
  useReadAloud.setState({ speaking: false, noVoice: false });
  useSettingsTab.setState({ tab: 'block' });
  useVoiceStore.setState({
    heard: null,
    reply: null,
    interim: '',
    problem: null,
    speakBack: true,
    voiceURI: '',
    speaking: false,
    speechProblem: false,
  });
  useSaveStatus.setState({ status: 'saved', conflicts: [] });
  await i18n.changeLanguage('bg');
});

afterAll(() => {
  server.close();
});
