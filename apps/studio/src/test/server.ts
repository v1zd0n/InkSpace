import { setupServer } from 'msw/node';

import { createMockDb } from '../mocks/db';
import { createHandlers } from '../mocks/handlers';

/** The mock API for tests: the same handlers as in development, with data kept in memory. */
export const mockDb = createMockDb();
export const server = setupServer(...createHandlers(mockDb, { latency: 0 }));
