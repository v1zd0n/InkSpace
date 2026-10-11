import { safeUrl } from '@ssb/blocks';
import { type Breakpoint, breakpoints, type Style, type StyleProperty } from '@ssb/schema';
import type { z } from 'zod';

import type { FieldSpec } from './controls';

/** Why a value was not applied; the code names its message in editor.properties.errors. */
export type FieldErrorCode =
  | 'required'
  | 'tooShort'
  | 'tooLong'
  | 'tooSmall'
  | 'tooBig'
  | 'number'
  | 'wholeNumber'
  | 'option'
  | 'format'
  | 'colour'
  | 'unsafeUrl'
  | 'notAllowed'
  | 'invalid';

export interface FieldProblem {
  readonly code: FieldErrorCode;
  /** Number of characters for tooShort and tooLong. */
  readonly count?: number;
  readonly min?: number;
  readonly max?: number;
}

/** The text a field shows for a value; missing values show as an empty field. */
export function inputText(value: unknown): string {
  return value === undefined || value === null ? '' : String(value);
}

/**
 * The value of what someone typed. Clearing an optional field gives undefined, which removes the
 * value. Text is kept exactly as typed, so spaces at the end survive while people write.
 */
export function parseInput(field: FieldSpec, raw: string): unknown {
  if (field.optional && raw.trim() === '') return undefined;
  if (field.kind === 'number') return raw.trim() === '' ? Number.NaN : Number(raw);
  return raw;
}

/** Same value, also for objects that are equal but not the same object. */
export function sameValue(a: unknown, b: unknown): boolean {
  return Object.is(a, b) || JSON.stringify(a) === JSON.stringify(b);
}

/** The message for the first thing Zod found wrong with a value. */
export function issueProblem(issue: z.core.$ZodIssue | undefined, field: FieldSpec): FieldProblem {
  if (!issue) return { code: 'invalid' };
  switch (issue.code) {
    case 'too_small': {
      const minimum = Number(issue.minimum);
      if (issue.origin !== 'string') return { code: 'tooSmall', min: minimum };
      return minimum <= 1 ? { code: 'required' } : { code: 'tooShort', count: minimum };
    }
    case 'too_big': {
      const maximum = Number(issue.maximum);
      return issue.origin === 'string'
        ? { code: 'tooLong', count: maximum }
        : { code: 'tooBig', max: maximum };
    }
    case 'invalid_type':
      if (String(issue.expected) === 'int') return { code: 'wholeNumber' };
      return { code: String(issue.expected) === 'number' ? 'number' : 'invalid' };
    case 'invalid_value':
      return { code: 'option' };
    case 'invalid_format':
    case 'invalid_union':
      return { code: field.kind === 'colour' ? 'colour' : 'format' };
    case 'custom':
      return { code: 'notAllowed' };
    default:
      return { code: 'invalid' };
  }
}

/**
 * Checks a new value against the field's schema; null when it may be applied. Links and images
 * must also be safe (no javascript: and the like), because the page would drop them anyway.
 */
export function checkField(field: FieldSpec, value: unknown): FieldProblem | null {
  if (value === undefined) return field.optional ? null : { code: 'required' };
  if (
    (field.kind === 'url' || field.kind === 'image') &&
    typeof value === 'string' &&
    value.trim() !== '' &&
    safeUrl(value) === null
  ) {
    return { code: 'unsafeUrl' };
  }
  const result = field.schema.safeParse(value);
  return result.success ? null : issueProblem(result.error.issues[0], field);
}

/** A style value as one view shows it. */
export interface StyleValue {
  readonly value: unknown;
  /** The view the value comes from; null when no view sets it and the block type decides. */
  readonly from: Breakpoint | null;
}

/**
 * The value of a style property in one view: set there or inherited from a wider view
 * (base → tablet → mobile), like the CSS generator does it. Column spans are the exception:
 * phones stack columns unless a phone span is set.
 */
export function styleValueAt(
  style: Style,
  breakpoint: Breakpoint,
  property: StyleProperty,
): StyleValue {
  for (let index = breakpoints.indexOf(breakpoint); index >= 0; index -= 1) {
    const from = breakpoints[index]!;
    if (property === 'span' && breakpoint === 'mobile' && from !== 'mobile') break;
    const value = style[from]?.[property];
    if (value !== undefined) return { value, from };
  }
  return { value: undefined, from: null };
}

/**
 * What to store when a style changes in one view; undefined stores nothing there. A value equal
 * to the inherited one would only repeat it, and `false` where nothing is inherited is how
 * blocks already are (a block is shown unless it is hidden).
 */
export function styleValueToStore(
  style: Style,
  breakpoint: Breakpoint,
  property: StyleProperty,
  value: unknown,
): unknown {
  if (value === undefined) return undefined;
  const inherited = styleValueAt({ ...style, [breakpoint]: undefined }, breakpoint, property);
  if (sameValue(value, inherited.value)) return undefined;
  if (value === false && inherited.value === undefined) return undefined;
  return value;
}
