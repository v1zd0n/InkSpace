import { newBlock } from '@ssb/blocks';
import type { Block, Operation } from '@ssb/schema';
import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { afterAll, beforeAll, beforeEach } from 'vitest';

import { type AppOptions, buildApp } from '../app.js';
import { loadConfig, testDatabaseUrl } from '../config.js';
import { createDatabase, type Database } from '../db/client.js';
import { resetDatabase } from '../db/reset.js';
import { memoryStorage } from '../media/storage.js';
import { sessionCookieName } from '../auth/sessions.js';

export interface TestContext {
  app: FastifyInstance;
  db: Database;
}

/**
 * Builds the API on the real test database (see globalSetup.ts) for one test file and empties
 * every table before each test, so tests never see each other's data.
 */
export function useTestApp(options: Partial<AppOptions> = {}): TestContext {
  const context = {} as TestContext;
  let close: (() => Promise<void>) | undefined;

  beforeAll(async () => {
    const database = createDatabase(testDatabaseUrl(loadConfig().databaseUrl));
    close = database.close;
    context.db = database.db;
    context.app = await buildApp({
      db: database.db,
      storage: memoryStorage(),
      logger: false,
      ...options,
    });
  });

  beforeEach(async () => {
    await resetDatabase(context.db);
  });

  afterAll(async () => {
    await context.app?.close();
    await close?.();
  });

  return context;
}

export interface TestUser {
  id: string;
  email: string;
  name: string;
  /** Cookies to pass to `app.inject`, e.g. `{ cookies: user.cookies }`. */
  cookies: Record<string, string>;
}

let userCount = 0;

/** Registers a new account through the API and returns it with its session cookie. */
export async function registerUser(
  app: FastifyInstance,
  account: Partial<{ name: string; email: string; password: string }> = {},
): Promise<TestUser> {
  userCount += 1;
  const response = await app.inject({
    method: 'POST',
    url: '/api/auth/register',
    payload: {
      name: account.name ?? `Потребител ${userCount}`,
      email: account.email ?? `user${userCount}@example.com`,
      password: account.password ?? 'dobra-parola',
    },
  });
  if (response.statusCode !== 201) {
    throw new Error(`register failed: ${response.statusCode} ${response.body}`);
  }
  return { ...response.json<Omit<TestUser, 'cookies'>>(), cookies: sessionCookies(response) };
}

/** The session cookie a response set, ready to send back. */
export function sessionCookies(response: LightMyRequestResponse): Record<string, string> {
  const cookie = response.cookies.find((candidate) => candidate.name === sessionCookieName);
  if (!cookie) throw new Error('the response set no session cookie');
  return { [sessionCookieName]: cookie.value };
}

export interface TestProject {
  id: string;
  name: string;
  homePageId: string;
  role: string;
}

/** Creates a project through the API as the given user. */
export async function createProject(
  app: FastifyInstance,
  user: TestUser,
  name = 'Моят сайт',
): Promise<TestProject> {
  const response = await app.inject({
    method: 'POST',
    url: '/api/projects',
    cookies: user.cookies,
    payload: { name },
  });
  if (response.statusCode !== 201) {
    throw new Error(`create project failed: ${response.statusCode} ${response.body}`);
  }
  return response.json<TestProject>();
}

let blockCount = 0;

/** A valid section block with a heading inside, ready to insert into a page root. */
export function sectionBlock(title = 'Заглавие'): Block {
  blockCount += 1;
  return newBlock('section', {
    id: `section-${blockCount}`,
    children: [newBlock('heading', { id: `heading-${blockCount}`, props: { text: title } })],
  });
}

/** An operation that adds a section at the end of the root of a new (empty) page. */
export function insertSection(index = 0, title?: string): Operation {
  return { type: 'insert', parentId: 'root', index, block: sectionBlock(title) };
}

/** Saves operations on a page and returns the response. */
export function saveOperations(
  app: FastifyInstance,
  user: TestUser,
  project: TestProject,
  baseVersion: number,
  operations: unknown[],
  pageId = project.homePageId,
) {
  return app.inject({
    method: 'POST',
    url: `/api/projects/${project.id}/pages/${pageId}/operations`,
    cookies: user.cookies,
    payload: { baseVersion, operations },
  });
}

const boundary = '----ssb-test-boundary';

/** A multipart/form-data body with one file in the field `file`, like a browser sends. */
export function multipart(bytes: Buffer, filename: string, contentType: string, field = 'file') {
  const head = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="${field}"; filename="${filename}"\r\n` +
      `Content-Type: ${contentType}\r\n\r\n`,
  );
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`);
  return {
    payload: Buffer.concat([head, bytes, tail]),
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
  };
}
