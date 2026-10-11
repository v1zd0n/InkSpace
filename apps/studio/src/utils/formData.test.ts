import { describe, expect, it } from 'vitest';

import { formText } from './formData';

describe('formText', () => {
  it('returns text values and an empty string for missing fields or files', () => {
    const form = new FormData();
    form.set('email', 'ana@primer.bg');
    form.set('avatar', new Blob(['x']), 'avatar.png');

    expect(formText(form, 'email')).toBe('ana@primer.bg');
    expect(formText(form, 'missing')).toBe('');
    expect(formText(form, 'avatar')).toBe('');
  });
});
