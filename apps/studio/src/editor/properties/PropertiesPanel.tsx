import { announce } from '@ssb/a11y';
import { registry } from '@ssb/blocks';
import {
  type Block,
  blockMetaSchema,
  checkOp,
  defaultTokens,
  type DesignTokens,
  type Operation,
  parseTokenRef,
  spacingValue,
  type StylePatch,
  type StyleProperty,
} from '@ssb/schema';
import type { TFunction } from 'i18next';
import { useId, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { blockLabels, blockName } from '../blockLabels';
import { breakpointDevices, deviceBreakpoints, useEditorStore } from '../editorStore';
import { useSettledAnnouncer } from '../useSettledAnnouncer';
import { type FieldSpec, fieldSpec, fieldSpecs, styleFieldSpecs } from './controls';
import { customControlNames } from './customControls';
import { type FieldProblem, styleValueAt, styleValueToStore } from './fieldValues';
import { blockColours, colourOf } from './colourContext';
import { type FieldColours, type FieldTexts, PropertyField } from './PropertyField';

const isColourProperty = (name: string): name is 'color' | 'backgroundColor' =>
  name === 'color' || name === 'backgroundColor';

/**
 * Fields whose change is a choice (a list, a switch, a colour) say what was chosen once the
 * choice settles. Typing is not said: screen readers already read back what people type.
 */
const choiceKinds: ReadonlySet<FieldSpec['kind']> = new Set([
  'select',
  'token',
  'switch',
  'colour',
]);

/** The name people give a block in the layers tree, edited in "Advanced". */
const layerNameField = fieldSpec('name', blockMetaSchema.shape.name);

interface StyleText {
  label: string;
  help?: string;
  options?: Record<string, string>;
}

/** Name of a design token in the UI language, e.g. "Стъпка 4 (1rem)"; undefined for other values. */
function tokenLabel(t: TFunction, tokens: DesignTokens, value: string): string | undefined {
  const ref = parseTokenRef(value);
  switch (ref?.kind) {
    case 'color':
      return t(`editor.properties.tokens.colour.${ref.name}`);
    case 'font':
      return t(`editor.properties.tokens.font.${ref.name}`);
    case 'space':
      return t('editor.properties.tokens.space', {
        step: ref.step,
        size: spacingValue(tokens.spacing.unit, ref.step),
      });
    case 'radius':
      return t(`editor.properties.tokens.radius.${ref.name}`, { px: tokens.radii[ref.name] });
    default:
      return undefined;
  }
}

/** Changes the page with one operation, after checking it against the block definitions. */
function useCommit() {
  const apply = useEditorStore((state) => state.apply);
  /** `group`: changes of one field that follow each other quickly are one undo step. */
  return (op: Operation, label: string, group?: string): FieldProblem | null => {
    const page = useEditorStore.getState().page;
    if (!page || checkOp(page, op, registry)) return { code: 'invalid' };
    apply([op], label, group === undefined ? {} : { group });
    return null;
  };
}

/**
 * Settings of the selected block, generated from its definition: the props schema gives the
 * "Content" and "Advanced" fields, the block's `styles` list gives the "Style" fields of the
 * current view. Every change is one operation (updateProps, updateStyle or updateMeta), so a new
 * block needs no panel code of its own.
 */
export function PropertiesPanel({ block }: { block: Block }) {
  const { t, i18n } = useTranslation();
  const device = useEditorStore((state) => state.device);
  const tokens = useEditorStore((state) => state.site?.tokens) ?? defaultTokens;
  const commit = useCommit();
  const sayChange = useSettledAnnouncer();
  const contentId = useId();
  const styleId = useId();
  const advancedId = useId();

  const definition = registry.get(block.type);
  const labels = blockLabels(block.type, i18n.language);
  const breakpoint = deviceBreakpoints[device];
  const name = blockName(block, i18n.language);
  const customNames = [...customControlNames()].join();
  const props = useMemo(
    () =>
      definition
        ? fieldSpecs(definition.props, new Set(customNames ? customNames.split(',') : []))
        : [],
    [definition, customNames],
  );
  const styles = useMemo(() => styleFieldSpecs(definition?.styles ?? []), [definition]);
  const styleTexts = t('editor.properties.styles', { returnObjects: true }) as Record<
    string,
    StyleText
  >;

  const page = useEditorStore((state) => state.page);
  const around = page ? blockColours(page, block.id, breakpoint, tokens) : undefined;
  const colours: FieldColours = {
    resolve: (ref) => colourOf(tokens, ref),
    fallback: (field) =>
      around && isColourProperty(field.name) ? around.fallback(field.name) : tokens.colors.text,
    partner: (field) =>
      around && isColourProperty(field.name) ? around.partner(field.name) : undefined,
  };
  const propTexts: FieldTexts = {
    label: (field) => labels?.props[field.labelKey]?.label ?? field.name,
    help: (field) => labels?.props[field.labelKey]?.help,
    option: (field, value) =>
      tokenLabel(t, tokens, value) ?? labels?.props[field.labelKey]?.options?.[value] ?? value,
  };
  /**
   * A style field in the current view: selects and colours show the view's own value (their
   * empty choice names the inherited one); switches and numbers show what applies. In tablet and
   * phone views a note says where an inherited value comes from.
   */
  const styleView = (field: FieldSpec) => {
    const property = field.name as StyleProperty;
    const own = block.style[breakpoint]?.[property];
    const inherited = styleValueAt(
      { ...block.style, [breakpoint]: undefined },
      breakpoint,
      property,
    );
    const showsOwn = field.kind === 'select' || field.kind === 'token' || field.kind === 'colour';
    const from = inherited.from ? t(`editor.device.${breakpointDevices[inherited.from]}`) : null;
    return {
      value: showsOwn ? own : styleValueAt(block.style, breakpoint, property).value,
      own,
      inherited: inherited.value,
      from,
    };
  };
  const optionName = (field: FieldSpec, value: unknown) =>
    typeof value === 'string'
      ? (tokenLabel(t, tokens, value) ?? styleTexts[field.name]?.options?.[value] ?? value)
      : String(value);
  const styleFieldTexts: FieldTexts = {
    label: (field) => styleTexts[field.name]?.label ?? field.name,
    help: (field) => styleTexts[field.name]?.help,
    option: (field, value) => optionName(field, value),
    defaultOption: (field) => {
      const { inherited, from } = styleView(field);
      return from && inherited !== undefined
        ? t('editor.properties.inheritedOption', {
            device: from,
            value: optionName(field, inherited),
          })
        : t('editor.properties.default');
    },
  };
  const metaTexts: FieldTexts = {
    label: () => t('editor.properties.layerName'),
    help: () => t('editor.properties.layerNameHelp'),
    option: (_field, value) => value,
  };

  /** "„Подравняване“ на „Заглавие“: В средата." after a choice that changed the page. */
  const announceChoice = (field: FieldSpec, value: unknown, texts: FieldTexts) => {
    if (!choiceKinds.has(field.kind)) return;
    const shown =
      value === undefined || value === null || value === ''
        ? (texts.defaultOption?.(field) ?? t('editor.properties.default'))
        : typeof value === 'boolean'
          ? t(value ? 'editor.announce.on' : 'editor.announce.off')
          : texts.option(field, String(value));
    sayChange(
      t('editor.announce.changed', { field: texts.label(field), block: name, value: shown }),
    );
  };

  const commitProp = (field: FieldSpec, value: unknown) => {
    const problem = commit(
      { type: 'updateProps', id: block.id, patch: { [field.name]: value ?? null } },
      t('editor.history.change', { field: propTexts.label(field), block: name }),
      `props:${block.id}:${field.name}`,
    );
    if (!problem) announceChoice(field, value, propTexts);
    return problem;
  };

  const commitStyle = (field: FieldSpec, value: unknown) => {
    const property = field.name as StyleProperty;
    const stored = styleValueToStore(block.style, breakpoint, property, value);
    if (stored === undefined && block.style[breakpoint]?.[property] === undefined) return null;
    const problem = commit(
      {
        type: 'updateStyle',
        id: block.id,
        breakpoint,
        patch: { [property]: stored ?? null } as StylePatch,
      },
      t('editor.history.changeStyle', {
        field: styleFieldTexts.label(field),
        block: name,
        device: t(`editor.device.${device}`),
      }),
      `style:${block.id}:${breakpoint}:${field.name}`,
    );
    if (!problem) announceChoice(field, value, styleFieldTexts);
    return problem;
  };

  const resetStyle = (field: FieldSpec) => {
    const label = styleFieldTexts.label(field);
    const problem = commit(
      {
        type: 'updateStyle',
        id: block.id,
        breakpoint,
        patch: { [field.name]: null } as StylePatch,
      },
      t('editor.history.changeStyle', {
        field: label,
        block: name,
        device: t(`editor.device.${device}`),
      }),
    );
    if (!problem) announce(t('editor.properties.resetDone', { field: label }));
    return problem;
  };

  const commitName = (value: unknown) =>
    commit(
      {
        type: 'updateMeta',
        id: block.id,
        patch: { name: typeof value === 'string' ? value : null },
      },
      t('editor.history.rename', { label: name }),
      `meta:${block.id}:name`,
    );

  const propField = (field: FieldSpec) => (
    <PropertyField
      key={field.name}
      field={field}
      value={block.props[field.name]}
      texts={propTexts}
      colours={{ ...colours, partner: () => undefined }}
      onCommit={(value) => commitProp(field, value)}
    />
  );
  const content = props.filter((field) => field.group === 'content');
  const advanced = props.filter((field) => field.group === 'advanced');

  return (
    <div className="properties">
      {labels && <p className="properties__description">{labels.description}</p>}
      {definition ? (
        <>
          <div role="group" aria-labelledby={contentId} className="properties__group">
            <h3 id={contentId} className="properties__title">
              {t('editor.properties.content')}
            </h3>
            {content.length ? (
              content.map(propField)
            ) : (
              <p className="properties__empty">{t('editor.properties.noContent')}</p>
            )}
          </div>
          <div role="group" aria-labelledby={styleId} className="properties__group">
            <h3 id={styleId} className="properties__title">
              {t('editor.properties.style')}
            </h3>
            {styles.length ? (
              <>
                <p className="properties__scope">{t(`editor.properties.styleScope.${device}`)}</p>
                {styles.map((field) => {
                  const view = styleView(field);
                  return (
                    <PropertyField
                      // A field per view, so text typed in one view never shows in another.
                      key={`${breakpoint}:${field.name}`}
                      field={field}
                      value={view.value}
                      texts={styleFieldTexts}
                      colours={colours}
                      note={
                        view.own === undefined && view.from && view.inherited !== undefined
                          ? t('editor.properties.inheritedFrom', { device: view.from })
                          : undefined
                      }
                      reset={
                        view.own !== undefined && breakpoint !== 'base'
                          ? {
                              label: t('editor.properties.reset'),
                              onReset: () => resetStyle(field),
                            }
                          : undefined
                      }
                      onCommit={(value) => commitStyle(field, value)}
                    />
                  );
                })}
              </>
            ) : (
              <p className="properties__empty">{t('editor.properties.noStyle')}</p>
            )}
          </div>
        </>
      ) : (
        <p className="properties__empty">{t('editor.properties.unknownType')}</p>
      )}
      <div role="group" aria-labelledby={advancedId} className="properties__group">
        <h3 id={advancedId} className="properties__title">
          {t('editor.properties.advanced')}
        </h3>
        <PropertyField
          field={layerNameField}
          value={block.meta?.name}
          texts={metaTexts}
          onCommit={commitName}
        />
        {advanced.map(propField)}
      </div>
    </div>
  );
}
