import { describe, expect, it } from 'vitest';

import type { KeyValueStorage } from '../utils/storage';
import { createMockDb, demoAccount } from './db';

function memoryStorage(): KeyValueStorage & { values: Map<string, string> } {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
  };
}

describe('createMockDb', () => {
  it('starts with the demo account, its three projects and no session', () => {
    const db = createMockDb();

    const demo = db.findUserByEmail(demoAccount.email);
    expect(demo?.name).toBe(demoAccount.name);
    expect(db.listProjects(demo?.id ?? '')).toHaveLength(3);
    expect(db.sessionUser()).toBeNull();
  });

  it('finds users by email ignoring case and surrounding spaces', () => {
    const db = createMockDb();
    expect(db.findUserByEmail(`  ${demoAccount.email.toUpperCase()} `)).toBeDefined();
  });

  it('checks passwords', () => {
    const db = createMockDb();
    expect(db.checkCredentials(demoAccount.email, demoAccount.password)?.email).toBe(
      demoAccount.email,
    );
    expect(db.checkCredentials(demoAccount.email, 'wrong')).toBeUndefined();
  });

  it('never exposes passwords', () => {
    const db = createMockDb();
    const user = db.createUser({ name: 'Ана', email: 'ana@primer.bg', password: 'tainaparola' });
    expect(user).not.toHaveProperty('password');
    expect(db.findUserByEmail('ana@primer.bg')).not.toHaveProperty('password');
  });

  it('keeps sessions and only shows a user their own projects', () => {
    const db = createMockDb();
    const user = db.createUser({ name: 'Ана', email: 'ana@primer.bg', password: 'tainaparola' });

    db.startSession(user.id);
    expect(db.sessionUser()).toEqual(user);
    expect(db.listProjects(user.id)).toEqual([]);
    expect(db.findProject(user.id, 'demo-blog')).toBeUndefined();

    db.endSession();
    expect(db.sessionUser()).toBeNull();
  });

  it('saves to storage and loads the saved data again', () => {
    const storage = memoryStorage();
    const user = createMockDb(storage).createUser({
      name: 'Ана',
      email: 'ana@primer.bg',
      password: 'tainaparola',
    });

    expect(createMockDb(storage).findUserByEmail('ana@primer.bg')).toEqual(user);
  });

  it('starts over when the saved data is broken', () => {
    const storage = memoryStorage();
    storage.setItem('ssb.mock-api', '{not json');

    expect(createMockDb(storage).findUserByEmail(demoAccount.email)).toBeDefined();
  });

  it('starts over when the saved data comes from an older version of the studio', () => {
    const storage = memoryStorage();
    storage.setItem(
      'ssb.mock-api',
      JSON.stringify({ users: [], projects: [], sessionUserId: null }),
    );

    expect(createMockDb(storage).findUserByEmail(demoAccount.email)).toBeDefined();
  });

  it('gives every demo project its home page', () => {
    const db = createMockDb();
    const demo = db.findUserByEmail(demoAccount.email);
    for (const project of db.listProjects(demo?.id ?? '')) {
      expect(db.getPage(demo?.id ?? '', project.id, project.homePageId)?.page.id).toBe(
        project.homePageId,
      );
    }
  });

  it('reset() brings back the starting data', () => {
    const db = createMockDb();
    db.createUser({ name: 'Ана', email: 'ana@primer.bg', password: 'tainaparola' });

    db.reset();

    expect(db.findUserByEmail('ana@primer.bg')).toBeUndefined();
  });
});
