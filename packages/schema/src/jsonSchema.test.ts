import { describe, expect, it } from 'vitest';

import { buildJsonSchemas } from './jsonSchema.js';

describe('buildJsonSchemas', () => {
  const schemas = buildJsonSchemas();

  it('builds a draft 2020-12 schema for each format', () => {
    expect(Object.keys(schemas)).toEqual(['page', 'site', 'operation', 'siteOperation', 'tokens']);
    for (const schema of Object.values(schemas)) {
      expect(schema.$schema).toBe('https://json-schema.org/draft/2020-12/schema');
    }
  });

  it('can be saved as JSON', () => {
    expect(() => JSON.stringify(schemas)).not.toThrow();
  });

  it('describes the recursive block tree under a readable name, with the token patterns', () => {
    expect(schemas.page.$defs).toHaveProperty('Block');
    const page = JSON.stringify(schemas.page);
    expect(page).toContain('"#/$defs/Block"');
    expect(page).toContain('token:space-');
  });

  it('lists every operation type', () => {
    const operation = JSON.stringify(schemas.operation);
    for (const type of ['insert', 'remove', 'move', 'updateProps', 'updateStyle', 'updateMeta']) {
      expect(operation).toContain(`"${type}"`);
    }
  });

  it('describes the site operations for the design tokens', () => {
    const siteOperation = JSON.stringify(schemas.siteOperation);
    expect(siteOperation).toContain('"updateTokens"');
    expect(siteOperation).toContain('"colors"');
  });
});
