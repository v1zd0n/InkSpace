import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { isMockAnswer, mockProbePath } from './handlers';
import { MockApiProblem } from './MockApiProblem';

describe('the mock API knows itself', () => {
  it('answers its own address, and nothing else counts as its answer', async () => {
    const response = await fetch(new URL(mockProbePath, window.location.origin));
    expect(isMockAnswer(await response.json())).toBe(true);
    expect(isMockAnswer(null)).toBe(false);
    expect(isMockAnswer('<!doctype html>')).toBe(false);
    expect(isMockAnswer({ mock: 'yes' })).toBe(false);
  });

  it('says how to bring it back when the browser bypasses it', () => {
    render(<MockApiProblem />);
    expect(
      screen.getByRole('heading', { level: 1, name: 'Пробното API не отговаря' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Bypass for network/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Презареди' })).toBeInTheDocument();
  });
});
