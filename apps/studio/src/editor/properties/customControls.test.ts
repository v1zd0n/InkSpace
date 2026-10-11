import { describe, expect, it } from 'vitest';

import { customControlNames, propertyControl, registerPropertyControl } from './customControls';

const Stars = () => null;
const Other = () => null;

describe('custom property controls', () => {
  it('registers a control by name and removes it again', () => {
    const unregister = registerPropertyControl('stars', Stars);
    expect(propertyControl('stars')).toBe(Stars);
    expect(customControlNames().has('stars')).toBe(true);
    unregister();
    expect(propertyControl('stars')).toBeUndefined();
    expect(customControlNames().has('stars')).toBe(false);
  });

  it('refuses a second control with the same name', () => {
    const unregister = registerPropertyControl('stars', Stars);
    expect(() => registerPropertyControl('stars', Other)).toThrow(/already exists/);
    unregister();
  });

  it('only removes the control it registered', () => {
    const unregister = registerPropertyControl('stars', Stars);
    unregister();
    const unregisterOther = registerPropertyControl('stars', Other);
    unregister();
    expect(propertyControl('stars')).toBe(Other);
    unregisterOther();
  });
});
