import { describe, expect, it } from 'vitest';

import { licenceProblems } from './check-licences.mjs';

const pkg = (name) => ({ name, versions: ['1.0.0'] });

describe('licenceProblems', () => {
  it('accepts permissive and GPL-compatible licences', () => {
    expect(
      licenceProblems({
        MIT: [pkg('react')],
        'Apache-2.0': [pkg('idb-keyval')],
        '0BSD': [pkg('tslib')],
        ISC: [pkg('i18next')],
      }),
    ).toEqual([]);
  });

  it('accepts a dual licence when one of the choices is allowed', () => {
    expect(licenceProblems({ '(MIT OR CC-BY-4.0)': [pkg('dual')] })).toEqual([]);
  });

  it('accepts licences joined by AND only when every one of them is allowed', () => {
    expect(licenceProblems({ '(Apache-2.0 AND MIT)': [pkg('both')] })).toEqual([]);
    expect(licenceProblems({ '(MIT AND BUSL-1.1)': [pkg('mixed')] })).toEqual([
      { name: 'mixed', versions: ['1.0.0'], licence: '(MIT AND BUSL-1.1)' },
    ]);
  });

  it('accepts the font licence for font packages only', () => {
    expect(licenceProblems({ 'OFL-1.1': [pkg('@fontsource/lora')] })).toEqual([]);
    expect(licenceProblems({ 'OFL-1.1': [pkg('@fontsource-variable/inter')] })).toEqual([]);
    expect(licenceProblems({ 'OFL-1.1': [pkg('some-library')] })).toEqual([
      { name: 'some-library', versions: ['1.0.0'], licence: 'OFL-1.1' },
    ]);
  });

  it('reports licences that are not compatible with the GPL', () => {
    expect(
      licenceProblems({ 'BUSL-1.1': [pkg('zeta')], 'SSPL-1.0': [pkg('alpha')] }).map(
        ({ name }) => name,
      ),
    ).toEqual(['alpha', 'zeta']);
  });
});
