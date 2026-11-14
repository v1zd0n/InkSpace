import { describe, expect, it } from 'vitest';

import type { Project } from '../api/client';
import {
  defaultListChoice,
  filterProjects,
  readListChoice,
  saveListChoice,
  sortProjects,
} from './projectFilters';

function project(name: string, more: Partial<Project> = {}): Project {
  return {
    id: name,
    name,
    createdAt: '2026-10-01T10:00:00.000Z',
    updatedAt: '2026-10-01T10:00:00.000Z',
    publishedAt: null,
    homePageId: 'home',
    url: null,
    favourite: false,
    archived: false,
    pageCount: 1,
    preview: {
      colours: { background: '#ffffff', text: '#000000', primary: '#1d4ed8' },
      blocks: [],
    },
    ...more,
  };
}

const names = (projects: Project[]) => projects.map((item) => item.name);

const bakery = project('Пекарна „Слънце“', {
  updatedAt: '2026-11-10T10:00:00.000Z',
  publishedAt: '2026-11-01T10:00:00.000Z',
});
const museum = project('Блог за музеи', { updatedAt: '2026-11-12T10:00:00.000Z', favourite: true });
const garden = project('Апартамент с градина', { updatedAt: '2026-11-11T10:00:00.000Z' });
const old = project('Стар сайт', { archived: true, publishedAt: '2026-01-01T10:00:00.000Z' });
const all = [bakery, museum, garden, old];

describe('filterProjects', () => {
  it('hides archived projects except under "Архив"', () => {
    expect(names(filterProjects(all, 'all', ''))).toEqual([
      'Пекарна „Слънце“',
      'Блог за музеи',
      'Апартамент с градина',
    ]);
    expect(names(filterProjects(all, 'archive', ''))).toEqual(['Стар сайт']);
  });

  it('shows favourites, published or unpublished ones', () => {
    expect(names(filterProjects(all, 'favourites', ''))).toEqual(['Блог за музеи']);
    expect(names(filterProjects(all, 'published', ''))).toEqual(['Пекарна „Слънце“']);
    expect(names(filterProjects(all, 'unpublished', ''))).toEqual([
      'Блог за музеи',
      'Апартамент с градина',
    ]);
  });

  it('finds the words of a search at the start of words of the name', () => {
    expect(names(filterProjects(all, 'all', 'слън'))).toEqual(['Пекарна „Слънце“']);
    expect(names(filterProjects(all, 'all', 'МУЗЕИ блог'))).toEqual(['Блог за музеи']);
    expect(filterProjects(all, 'all', 'лънце')).toEqual([]);
  });
});

describe('sortProjects', () => {
  it('puts favourites first, then the last changed', () => {
    expect(names(sortProjects(all, 'changed'))).toEqual([
      'Блог за музеи',
      'Апартамент с градина',
      'Пекарна „Слънце“',
      'Стар сайт',
    ]);
  });

  it('orders by name in the Bulgarian alphabet', () => {
    expect(names(sortProjects(all, 'name'))).toEqual([
      'Блог за музеи',
      'Апартамент с градина',
      'Пекарна „Слънце“',
      'Стар сайт',
    ]);
  });

  it('puts the last published first, then the rest by their last change', () => {
    expect(names(sortProjects(all, 'published'))).toEqual([
      'Блог за музеи',
      'Пекарна „Слънце“',
      'Стар сайт',
      'Апартамент с градина',
    ]);
  });
});

describe('the choice of the list', () => {
  it('is remembered, and wrong or missing values give the default', () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => void values.set(key, value),
    };
    expect(readListChoice(storage)).toEqual(defaultListChoice);
    saveListChoice(storage, { show: 'archive', order: 'name' });
    expect(readListChoice(storage)).toEqual({ show: 'archive', order: 'name' });
    values.set('ssb.projectList', '{"show":"всички","order":"name"}');
    expect(readListChoice(storage)).toEqual({ show: 'all', order: 'name' });
    values.set('ssb.projectList', 'не е JSON');
    expect(readListChoice(storage)).toEqual(defaultListChoice);
    expect(readListChoice(null)).toEqual(defaultListChoice);
  });
});
