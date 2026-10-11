import {
  colorTokenNames,
  fontTokenNames,
  radiusTokenNames,
  spaceScale,
  styleDeclSchema,
  type StyleProperty,
} from '@ssb/schema';
import type { z } from 'zod';

/** The controls the properties panel can show. */
export type ControlKind =
  | 'text'
  | 'textarea'
  | 'url'
  | 'image'
  | 'select'
  | 'number'
  | 'switch'
  | 'colour'
  | 'token'
  | 'fieldset'
  | 'custom'
  | 'unsupported';

/** Where a prop appears in the panel. `.meta({ group: 'advanced' })` moves it to "Advanced". */
export type FieldGroup = 'content' | 'advanced';

/** What the panel needs to show one field and to check its values. */
export interface FieldSpec {
  /** Key of the value in its object: the prop name or the style property. */
  readonly name: string;
  /** Key of the field's texts: its `.describe()` key, otherwise its name. */
  readonly labelKey: string;
  readonly kind: ControlKind;
  /** The value may be left out: clearing the field removes it. */
  readonly optional: boolean;
  readonly group: FieldGroup;
  /** The field's own schema; new values are checked against it before anything changes. */
  readonly schema: z.ZodType;
  readonly minLength?: number;
  readonly maxLength?: number;
  readonly min?: number;
  readonly max?: number;
  /** 1 for whole numbers. */
  readonly step?: number;
  /** Numbers with both limits get a slider next to the number field. */
  readonly slider?: boolean;
  /** Values to choose from: enum values, or token references ("token:primary"). */
  readonly options?: readonly string[];
  /** The fields of a fieldset (a nested object). */
  readonly fields?: readonly FieldSpec[];
  /** Name of the custom control the studio registered for this field. */
  readonly control?: string;
}

/** Strings that may be longer than this get a text area instead of a one-line field. */
export const longTextLength = 200;

/** Controls a schema can ask for by name with `.meta({ control })`. */
const builtInControls: ReadonlySet<string> = new Set([
  'text',
  'textarea',
  'url',
  'image',
  'colour',
]);

const colourTokens = colorTokenNames.map((name) => `token:${name}`);
const otherTokens = [
  ...fontTokenNames.map((name) => `token:${name}`),
  ...spaceScale.map((_, index) => `token:space-${index + 1}`),
  ...radiusTokenNames.map((name) => `token:radius-${name}`),
];

/** Wrappers that only say a value may be missing; the control comes from what is inside. */
const optionalWrappers = new Set(['optional', 'nullable', 'default']);

type Meta = Readonly<Record<string, unknown>>;

const typeOf = (schema: z.ZodType): string => schema._zod.def.type;

function finite(value: number | null | undefined): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

/**
 * Strings that only accept design tokens (and maybe #rrggbb colours) get a token picker. Found by
 * asking the schema itself, so a new token-like value needs no change here.
 */
function tokenField(schema: z.ZodType): Pick<FieldSpec, 'kind' | 'options'> | null {
  const accepts = (value: string) => schema.safeParse(value).success;
  if (accepts('free text')) return null;
  if (accepts('#336699')) return { kind: 'colour', options: colourTokens.filter(accepts) };
  const options = [...colourTokens, ...otherTokens].filter(accepts);
  return options.length ? { kind: 'token', options } : null;
}

function stringField(schema: z.ZodString, control: string | undefined): Partial<FieldSpec> {
  const limits = {
    ...(finite(schema.minLength) !== undefined && { minLength: finite(schema.minLength) }),
    ...(finite(schema.maxLength) !== undefined && { maxLength: finite(schema.maxLength) }),
  };
  if (control === 'colour') {
    return { kind: 'colour', options: colourTokens.filter((ref) => schema.safeParse(ref).success) };
  }
  if (control && builtInControls.has(control)) {
    return { kind: control as ControlKind, ...limits };
  }
  const tokens = tokenField(schema);
  if (tokens) return tokens;
  const long = (limits.maxLength ?? 0) > longTextLength;
  return { kind: long ? 'textarea' : 'text', ...limits };
}

function numberField(schema: z.ZodNumber): Partial<FieldSpec> {
  const min = finite(schema.minValue);
  const max = finite(schema.maxValue);
  return {
    kind: 'number',
    ...(min !== undefined && { min }),
    ...(max !== undefined && { max }),
    ...(schema.isInt && { step: 1 }),
    slider: min !== undefined && max !== undefined,
  };
}

/**
 * The control for one field, read from its Zod schema: string → text field (text area when it
 * may be long), enum → select, number with limits → number field and slider, boolean → switch,
 * object → fieldset, token or colour strings → token or colour picker. `.meta({ control })` asks
 * for a built-in control ("textarea", "url", "image", "colour") or a custom one the studio
 * registered; `customControls` names those.
 */
export function fieldSpec(
  name: string,
  schema: z.ZodType,
  customControls: ReadonlySet<string> = new Set(),
): FieldSpec {
  let inner = schema;
  let optional = false;
  let meta: Meta = schema.meta() ?? {};
  while (optionalWrappers.has(typeOf(inner))) {
    optional = true;
    inner = (inner._zod.def as unknown as { innerType: z.ZodType }).innerType;
    // The outer schema wins: .meta() can sit on either side of .optional().
    meta = { ...inner.meta(), ...meta };
  }

  const control = typeof meta.control === 'string' ? meta.control : undefined;
  const base = {
    name,
    labelKey: schema.description ?? inner.description ?? name,
    optional,
    group: meta.group === 'advanced' ? 'advanced' : 'content',
    schema,
  } as const;

  if (control && customControls.has(control)) return { ...base, kind: 'custom', control };

  switch (typeOf(inner)) {
    case 'string':
      return { ...base, kind: 'text', ...stringField(inner as z.ZodString, control) };
    case 'union':
      return { ...base, kind: 'unsupported', ...tokenField(inner) };
    case 'enum':
      return {
        ...base,
        kind: 'select',
        options: (inner as z.ZodEnum).options.map(String),
      };
    case 'number':
      return { ...base, kind: 'number', ...numberField(inner as z.ZodNumber) };
    case 'boolean':
      return { ...base, kind: 'switch' };
    case 'object':
      return {
        ...base,
        kind: 'fieldset',
        fields: fieldSpecs(inner as z.ZodObject, customControls),
      };
    default:
      return { ...base, kind: 'unsupported' };
  }
}

/** The fields of an object schema (a block's props), in the order they are declared. */
export function fieldSpecs(
  schema: z.ZodObject,
  customControls: ReadonlySet<string> = new Set(),
): FieldSpec[] {
  return Object.entries(schema.shape).map(([name, field]) =>
    fieldSpec(name, field as z.ZodType, customControls),
  );
}

/** Style fields for the style properties a block supports, from the page format's style schema. */
export function styleFieldSpecs(properties: readonly StyleProperty[]): FieldSpec[] {
  return properties.map((property) => fieldSpec(property, styleDeclSchema.shape[property]));
}
