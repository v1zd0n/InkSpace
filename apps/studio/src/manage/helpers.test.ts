import { describe, expect, it } from 'vitest';

import type { Submission } from '../api/manage';
import { isHttpsUrl } from './panels/AdvancedPanel';
import { domainStep } from './panels/DomainPanel';
import { filterSubmissions } from './panels/FormsPanel';
import { lengthNote, seoLimits } from './panels/SeoPanel';
import { busiestDay, periods } from './panels/VisitorsPanel';

const submission = (id: string, name: string, email: string, message: string): Submission => ({
  id,
  formId: 'mail-form',
  receivedAt: '2026-10-08T12:00:00.000Z',
  name,
  email,
  message,
});

describe('filterSubmissions', () => {
  const items = [
    submission('1', 'Мария Петрова', 'maria@primer.bg', 'Колко струва тортата?'),
    submission('2', 'Иван Георгиев', 'ivan@primer.bg', 'Работите ли в неделя?'),
  ];

  it('keeps every message for an empty filter', () => {
    expect(filterSubmissions(items, '  ')).toEqual(items);
  });

  it('looks in the name, the email and the text, in any letter case', () => {
    expect(filterSubmissions(items, 'МАРИЯ').map((item) => item.id)).toEqual(['1']);
    expect(filterSubmissions(items, 'ivan@').map((item) => item.id)).toEqual(['2']);
    expect(filterSubmissions(items, 'неделя').map((item) => item.id)).toEqual(['2']);
    expect(filterSubmissions(items, 'няма такова')).toEqual([]);
  });
});

describe('lengthNote', () => {
  it('counts the characters up to the limit', () => {
    expect(lengthNote(0, seoLimits.title)).toEqual({ key: 'within', count: 0 });
    expect(lengthNote(70, seoLimits.title)).toEqual({ key: 'within', count: 70 });
  });

  it('says how many characters are too many', () => {
    expect(lengthNote(161, seoLimits.description)).toEqual({ key: 'over', count: 1 });
  });
});

describe('domainStep', () => {
  const address = 'https://demo-blog.sites.example';

  it('starts at writing the domain', () => {
    expect(domainStep({ address, custom: null })).toBe(1);
  });

  it('waits for the records, then the domain works', () => {
    const custom = { name: 'maria-blog.bg', status: 'pending' as const, records: [] };
    expect(domainStep({ address, custom })).toBe(2);
    expect(domainStep({ address, custom: { ...custom, status: 'active' } })).toBe(3);
  });
});

describe('busiestDay', () => {
  it('finds the first day with the most visits', () => {
    expect(
      busiestDay([
        { date: '2026-10-01', visits: 3 },
        { date: '2026-10-02', visits: 9 },
        { date: '2026-10-03', visits: 9 },
      ]),
    ).toEqual({ date: '2026-10-02', visits: 9 });
  });

  it('has none without days', () => {
    expect(busiestDay([])).toBeUndefined();
  });

  it('offers a week, a month and three months', () => {
    expect(periods).toEqual([7, 30, 90]);
  });
});

describe('isHttpsUrl', () => {
  it('takes https addresses only', () => {
    expect(isHttpsUrl('https://hooks.primer.bg/ssb')).toBe(true);
    expect(isHttpsUrl('  https://primer.bg  ')).toBe(true);
    expect(isHttpsUrl('http://primer.bg')).toBe(false);
    expect(isHttpsUrl('https://')).toBe(false);
    expect(isHttpsUrl('primer.bg')).toBe(false);
  });
});
