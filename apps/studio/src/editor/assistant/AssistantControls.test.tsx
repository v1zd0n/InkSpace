import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { useVoiceStore } from '../voice/voiceStore';
import { AssistantConnection } from './AssistantConnection';
import { AssistantVoice } from './AssistantVoice';
import { drawingAgentUrl, readDrawingConnection } from './drawingAgent';

describe('the snail connection', () => {
  it('uses the embedded service when an optional external address is blank', () => {
    try {
      for (const value of ['', '   ']) {
        vi.stubEnv('VITE_AGENT_URL', value);
        expect(drawingAgentUrl()).toBe('/__assistant');
      }
      vi.stubEnv('VITE_AGENT_URL', 'http://127.0.0.1:8100/');
      expect(drawingAgentUrl()).toBe('http://127.0.0.1:8100');
    } finally {
      vi.unstubAllEnvs();
    }
  });
  it('explains local setup when the model is missing and rechecks on request', async () => {
    const load = vi
      .fn()
      .mockResolvedValue({ state: 'model-missing', model: 'custom-model', provider: 'ollama' });
    render(<AssistantConnection load={load} />);
    await screen.findByText('Липсва моделът за рисуване');
    await userEvent.click(screen.getByText('Липсва моделът за рисуване'));
    expect(screen.getByText(/ollama pull custom-model/)).toBeVisible();
    load.mockResolvedValue({ state: 'ready', model: 'custom-model', provider: 'ollama' });
    await userEvent.click(screen.getByRole('button', { name: 'Провери връзката' }));
    await screen.findByText('Локален AI · custom-model');
    expect(load).toHaveBeenCalledTimes(2);
  });
  it('handles an unavailable service and reads the real status response format', async () => {
    render(
      <AssistantConnection
        load={async () => {
          throw new Error('offline');
        }}
      />,
    );
    await screen.findByText('Включете сървъра на охлюва');
    expect(drawingAgentUrl()).toBe('/__assistant');
    expect((await readDrawingConnection(new AbortController().signal)).state).toBe(
      'ollama-offline',
    );
  });
});

describe('the snail microphone', () => {
  it('uses the existing listener for push to talk and hands free and shows the transcript', async () => {
    const listen = vi.fn();
    const stop = vi.fn();
    const setHandsFree = vi.fn();
    useVoiceStore.setState({
      supported: true,
      listening: false,
      handsFree: false,
      interim: '',
      heard: 'нарисувай лисица',
      problem: null,
      controls: { listen, stop, setHandsFree, runText: vi.fn() },
    });
    render(<AssistantVoice />);
    await userEvent.click(screen.getByRole('button', { name: 'Говори на охлюва' }));
    expect(listen).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole('button', { name: 'Без ръце' }));
    expect(setHandsFree).toHaveBeenCalledWith(true);
    expect(screen.getByRole('status')).toHaveTextContent('Чух: нарисувай лисица');
    useVoiceStore.setState({ listening: true });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Спри микрофона' })).toHaveAttribute(
        'aria-pressed',
        'true',
      ),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Спри микрофона' }));
    expect(stop).toHaveBeenCalledOnce();
  });
});
