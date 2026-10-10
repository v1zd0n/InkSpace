import type { Project, User } from '../api/client';
import { type KeyValueStorage, readStorage, writeStorage } from '../utils/storage';

/**
 * In-memory stand-in for services/api, used by the MSW handlers in development and tests
 * until the real API exists. Development only: the real API stores password hashes.
 */
interface StoredUser extends User {
  password: string;
}

interface StoredProject extends Project {
  ownerId: string;
}

interface MockData {
  users: StoredUser[];
  projects: StoredProject[];
  sessionUserId: string | null;
}

/** Ready-made account for trying the studio with `pnpm dev`. */
export const demoAccount = {
  name: 'Демо потребител',
  email: 'demo@primer.bg',
  password: 'demo-parola',
} as const;

const storageKey = 'ssb.mock-api';

// Dates are around midday UTC, so they show the same day in every time zone.
function seed(): MockData {
  const ownerId = 'user-demo';
  return {
    users: [{ id: ownerId, ...demoAccount }],
    projects: [
      {
        id: 'demo-blog',
        ownerId,
        name: 'Моят блог',
        createdAt: '2026-09-01T12:00:00.000Z',
        updatedAt: '2026-10-08T12:30:00.000Z',
        publishedAt: '2026-10-08T12:35:00.000Z',
      },
      {
        id: 'demo-bakery',
        ownerId,
        name: 'Пекарна „Слънце“',
        createdAt: '2026-09-15T12:00:00.000Z',
        updatedAt: '2026-10-05T12:00:00.000Z',
        publishedAt: null,
      },
      {
        id: 'demo-event',
        ownerId,
        name: 'Училищен концерт',
        createdAt: '2026-10-01T12:00:00.000Z',
        updatedAt: '2026-10-02T12:00:00.000Z',
        publishedAt: null,
      },
    ],
    sessionUserId: null,
  };
}

function isMockData(value: unknown): value is MockData {
  if (typeof value !== 'object' || value === null) return false;
  const data = value as Partial<MockData>;
  return Array.isArray(data.users) && Array.isArray(data.projects) && 'sessionUserId' in data;
}

function load(storage: KeyValueStorage | null): MockData | null {
  const saved = readStorage(storage, storageKey);
  if (!saved) return null;
  try {
    const parsed: unknown = JSON.parse(saved);
    return isMockData(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function publicUser({ id, email, name }: StoredUser): User {
  return { id, email, name };
}

function publicProject({ id, name, createdAt, updatedAt, publishedAt }: StoredProject): Project {
  return { id, name, createdAt, updatedAt, publishedAt };
}

function sameEmail(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export interface MockDb {
  reset(): void;
  findUserByEmail(email: string): User | undefined;
  checkCredentials(email: string, password: string): User | undefined;
  createUser(account: { name: string; email: string; password: string }): User;
  sessionUser(): User | null;
  startSession(userId: string): void;
  endSession(): void;
  listProjects(userId: string): Project[];
  findProject(userId: string, projectId: string): Project | undefined;
}

/** Creates the mock database. With storage (localStorage in the browser) it survives reloads. */
export function createMockDb(storage: KeyValueStorage | null = null): MockDb {
  let data = load(storage) ?? seed();

  function save() {
    writeStorage(storage, storageKey, JSON.stringify(data));
  }

  return {
    reset() {
      data = seed();
      save();
    },

    findUserByEmail(email) {
      const user = data.users.find((candidate) => sameEmail(candidate.email, email));
      return user && publicUser(user);
    },

    checkCredentials(email, password) {
      const user = data.users.find((candidate) => sameEmail(candidate.email, email));
      return user && user.password === password ? publicUser(user) : undefined;
    },

    createUser({ name, email, password }) {
      const user: StoredUser = {
        id: crypto.randomUUID(),
        name: name.trim(),
        email: email.trim(),
        password,
      };
      data.users.push(user);
      save();
      return publicUser(user);
    },

    sessionUser() {
      const user = data.users.find((candidate) => candidate.id === data.sessionUserId);
      return user ? publicUser(user) : null;
    },

    startSession(userId) {
      data.sessionUserId = userId;
      save();
    },

    endSession() {
      data.sessionUserId = null;
      save();
    },

    listProjects(userId) {
      return data.projects
        .filter((project) => project.ownerId === userId)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map(publicProject);
    },

    findProject(userId, projectId) {
      const project = data.projects.find(
        (candidate) => candidate.id === projectId && candidate.ownerId === userId,
      );
      return project && publicProject(project);
    },
  };
}
