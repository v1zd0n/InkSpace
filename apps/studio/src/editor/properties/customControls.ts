import type { ComponentType } from 'react';

import type { FieldSpec } from './controls';

/** What a custom control gets from the properties panel. */
export interface PropertyControlProps {
  readonly field: FieldSpec;
  readonly value: unknown;
  /** Id for the control's main element; the panel's visible label points to it. */
  readonly inputId: string;
  /** Ids of the field's help and error texts, for aria-describedby. */
  readonly describedBy: string | undefined;
  readonly invalid: boolean;
  /** The field's label, for controls that need it in an aria-label of a second element. */
  readonly label: string;
  /** Changes the value. The panel checks it and shows an error instead when it is not valid. */
  onChange(value: unknown): void;
}

export type PropertyControl = ComponentType<PropertyControlProps>;

const controls = new Map<string, PropertyControl>();

/**
 * The escape hatch for props the generic controls do not suit: a block asks for a control with
 * `.meta({ control: '<name>' })` and the studio registers a component under that name. Blocks
 * whose control is not registered still get the generic one. Returns a function that removes it.
 */
export function registerPropertyControl(name: string, control: PropertyControl): () => void {
  if (controls.has(name)) throw new Error(`A property control named "${name}" already exists`);
  controls.set(name, control);
  return () => {
    if (controls.get(name) === control) controls.delete(name);
  };
}

export function propertyControl(name: string): PropertyControl | undefined {
  return controls.get(name);
}

/** Names of the registered custom controls. */
export function customControlNames(): ReadonlySet<string> {
  return new Set(controls.keys());
}
