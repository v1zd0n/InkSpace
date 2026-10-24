import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { loginAsDemo, renderApp } from '../test/renderApp';
import {
  elapsed,
  formatDuration,
  mean,
  median,
  newUsabilitySession,
  readUsabilitySessions,
  sessionsCsv,
  susGrade,
  susScore,
  usabilitySummary,
  writeUsabilitySessions,
} from './usability';

describe('the SUS score', () => {
  it('is 0 to 100: odd statements count up, even ones down', () => {
    expect(susScore([3, 3, 3, 3, 3, 3, 3, 3, 3, 3])).toBe(50);
    expect(susScore([5, 1, 5, 1, 5, 1, 5, 1, 5, 1])).toBe(100);
    expect(susScore([1, 5, 1, 5, 1, 5, 1, 5, 1, 5])).toBe(0);
    expect(susScore([4, 2, 4, 1, 4, 2, 5, 2, 4, 3])).toBe(77.5);
  });

  it('waits until every statement is answered', () => {
    expect(susScore([3, 3, 3, 3, 3, 3, 3, 3, 3, null])).toBeNull();
    expect(susScore([3, 3])).toBeNull();
  });

  it('is said in words, with 68 as the average', () => {
    expect(susGrade(50)).toBe('poor');
    expect(susGrade(67.5)).toBe('belowAverage');
    expect(susGrade(68)).toBe('aboveAverage');
    expect(susGrade(85)).toBe('excellent');
  });
});

describe('measuring tasks', () => {
  it('shows minutes and seconds and adds the running part of a timer', () => {
    expect(formatDuration(65_000)).toBe('1:05');
    expect(formatDuration(0)).toBe('0:00');
    const task = { task: 1, ms: 10_000, errors: 0, help: 0, outcome: null, notes: '' };
    expect(elapsed(task, null, 99_000)).toBe(10_000);
    expect(elapsed(task, 90_000, 95_000)).toBe(15_000);
  });

  it('summarizes the sessions like the plan asks', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
    expect(median([])).toBeNull();
    expect(mean([1, 2, 3])).toBe(2);

    const first = newUsabilitySession('p1', '2027-01-20');
    first.tasks[0] = { ...first.tasks[0]!, ms: 300_000, errors: 2, help: 1 };
    first.sus = [3, 3, 3, 3, 3, 3, 3, 3, 3, 3];
    const second = newUsabilitySession('p2', '2027-01-20');
    second.tasks[0] = { ...second.tasks[0]!, ms: 200_000 };
    expect(usabilitySummary([first, second])).toEqual({
      participants: 2,
      medianFirstSite: 250_000,
      meanErrors: 1,
      meanHelp: 0.5,
      meanSus: 50,
      lowestSus: 50,
      highestSus: 50,
    });
  });

  it('writes one CSV row per session and keeps sessions in the browser', () => {
    const session = newUsabilitySession('p7', '2027-01-21');
    session.tasks[0] = {
      ...session.tasks[0]!,
      ms: 61_000,
      errors: 1,
      outcome: 'alone',
      notes: 'търсеше "Публикувай"',
    };
    const csv = sessionsCsv([session]);
    const [header, row] = csv.replace('﻿', '').split('\r\n');
    expect(header).toContain(
      'task 1 seconds,task 1 errors,task 1 help,task 1 outcome,task 1 notes',
    );
    expect(row).toMatch(/^p7,2027-01-21,,,61,1,0,alone,"търсеше ""Публикувай""",/);

    writeUsabilitySessions([session]);
    expect(readUsabilitySessions()[0]?.code).toBe('p7');
    window.localStorage.setItem('ssb.lab.usability', '{broken');
    expect(readUsabilitySessions()).toEqual([]);
  });
});

describe('the session page', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('times a task, counts errors, scores the SUS and saves the session', async () => {
    let now = 1_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    loginAsDemo();
    const { user } = renderApp('/lab/session');
    const code = await screen.findByRole('textbox', { name: 'Код на участника' });
    await user.clear(code);
    await user.type(code, 'p21');
    await user.type(
      screen.getByRole('textbox', { name: 'Помощна технология и настройки' }),
      'NVDA',
    );
    await user.click(screen.getByRole('button', { name: 'Започни сесията' }));
    expect(screen.getByRole('heading', { level: 2, name: 'Сесия с p21' })).toBeInTheDocument();

    const first = screen.getByRole('region', { name: 'Задача 1: Първият сайт' });
    await user.click(within(first).getByRole('button', { name: 'Пусни времето' }));
    expect(within(first).getByRole('button', { name: 'Спри времето' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    now += 65_000;
    await user.click(within(first).getByRole('button', { name: 'Спри времето' }));
    expect(within(first).getByRole('timer')).toHaveTextContent('1:05');
    await user.click(within(first).getByRole('button', { name: 'Грешка (сега 0)' }));
    await user.click(within(first).getByRole('button', { name: 'Грешка (сега 1)' }));
    await user.click(within(first).getByRole('radio', { name: 'Сам/а' }));

    for (const group of screen
      .getAllByRole('group')
      .filter(
        (element) => element.tagName === 'FIELDSET' && /^\d+\. /.test(element.textContent ?? ''),
      )) {
      await user.click(within(group).getByRole('radio', { name: '3' }));
    }
    await waitFor(() =>
      expect(screen.getByText('Резултат по SUS: 50 – слабо.')).toBeInTheDocument(),
    );

    await user.click(screen.getByRole('button', { name: 'Запази сесията' }));
    const table = screen.getByRole('table', {
      name: 'Запазени сесии с времето, грешките, молбите за помощ и SUS',
    });
    const row = within(table).getByRole('row', { name: /p21/ });
    expect(row).toHaveTextContent('1:05');
    expect(row).toHaveTextContent('50');
    expect(
      screen.getByText(/Участници: 1\. Средно време до първи сайт \(медиана\): 1:05\./),
    ).toBeInTheDocument();
    expect(readUsabilitySessions()[0]).toMatchObject({ code: 'p21', assistiveTech: 'NVDA' });
    expect(screen.getByRole('button', { name: 'Изтегли като CSV' })).toBeEnabled();
  });
});
