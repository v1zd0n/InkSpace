import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { fieldSpec } from './controls';
import {
  customControlNames,
  type PropertyControlProps,
  registerPropertyControl,
} from './customControls';
import { type FieldTexts, PropertyField } from './PropertyField';

const names: Record<string, string> = {
  stars: 'Звезди',
  link: 'Връзка',
  href: 'Адрес',
  external: 'Външна връзка',
};

const texts: FieldTexts = {
  label: (field) => names[field.name] ?? field.name,
  help: (field) => (field.name === 'link' ? 'Къде води картата.' : undefined),
  option: (_field, value) => value,
  swatch: () => undefined,
};

function Stars({ inputId, describedBy, invalid, value, onChange }: PropertyControlProps) {
  return (
    <input
      id={inputId}
      type="number"
      aria-describedby={describedBy}
      aria-invalid={invalid || undefined}
      value={String(value)}
      onChange={(event) => onChange(Number(event.target.value))}
    />
  );
}

const starsSchema = z.number().int().min(1).max(5).meta({ control: 'stars' });
let unregister = () => {};

afterEach(() => unregister());

describe('PropertyField with a custom control', () => {
  it('shows the registered control with the field label, help and errors', () => {
    unregister = registerPropertyControl('stars', Stars);
    const onCommit = vi.fn(() => null);
    render(
      <PropertyField
        field={fieldSpec('stars', starsSchema, customControlNames())}
        value={3}
        texts={texts}
        onCommit={onCommit}
      />,
    );

    const stars = screen.getByRole('spinbutton', { name: 'Звезди' });
    fireEvent.change(stars, { target: { value: '4' } });
    expect(onCommit).toHaveBeenCalledWith(4);

    // The panel checks custom values like any other: 9 stars is too many.
    fireEvent.change(stars, { target: { value: '9' } });
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(stars).toHaveAccessibleDescription(
      'Най-голямата позволена стойност е 5. Страницата не е променена.',
    );
    expect(stars).toHaveAttribute('aria-invalid', 'true');
  });

  it('says the setting cannot be changed when its control is gone', () => {
    unregister = registerPropertyControl('stars', Stars);
    const field = fieldSpec('stars', starsSchema, customControlNames());
    unregister();
    render(<PropertyField field={field} value={3} texts={texts} onCommit={() => null} />);
    expect(screen.getByText('Тази настройка още не може да се променя тук.')).toBeInTheDocument();
  });
});

describe('PropertyField with a nested object', () => {
  const link = fieldSpec(
    'link',
    z.object({ href: z.string().max(100), external: z.boolean().optional() }),
  );

  it('groups the nested fields in a fieldset named by its legend', () => {
    render(
      <PropertyField
        field={link}
        value={{ href: '/za-nas' }}
        texts={texts}
        onCommit={() => null}
      />,
    );
    const fieldset = screen.getByRole('group', { name: 'Връзка' });
    expect(fieldset).toHaveAccessibleDescription('Къде води картата.');
    expect(screen.getByRole('textbox', { name: 'Адрес' })).toHaveValue('/za-nas');
    expect(screen.getByRole('switch', { name: 'Външна връзка' })).not.toBeChecked();
  });

  it('changes the whole object when one nested field changes', async () => {
    const onCommit = vi.fn(() => null);
    render(
      <PropertyField field={link} value={{ href: '/za-nas' }} texts={texts} onCommit={onCommit} />,
    );
    fireEvent.change(screen.getByRole('textbox', { name: 'Адрес' }), {
      target: { value: '/kontakt' },
    });
    expect(onCommit).toHaveBeenLastCalledWith({ href: '/kontakt' });

    await userEvent.setup().click(screen.getByRole('switch', { name: 'Външна връзка' }));
    expect(onCommit).toHaveBeenLastCalledWith({ href: '/za-nas', external: true });
  });
});

describe('PropertyField errors', () => {
  it('shows the problem the panel reports when it cannot apply a valid value', () => {
    render(
      <PropertyField
        field={fieldSpec('title', z.string().max(20))}
        value="Начало"
        texts={texts}
        onCommit={() => ({ code: 'invalid' })}
      />,
    );
    const title = screen.getByRole('textbox', { name: 'title' });
    fireEvent.change(title, { target: { value: 'Ново' } });
    expect(title).toHaveValue('Ново');
    expect(title).toHaveAccessibleDescription(
      'Стойността не може да се използва. Страницата не е променена.',
    );
  });

  it('counts characters in the language of the studio', () => {
    render(
      <PropertyField
        field={fieldSpec('title', z.string().max(1))}
        value="а"
        texts={texts}
        onCommit={() => null}
      />,
    );
    const title = screen.getByRole('textbox', { name: 'title' });
    fireEvent.change(title, { target: { value: 'аб' } });
    expect(title).toHaveAccessibleDescription(
      'Позволен е най-много 1 знак. Страницата не е променена.',
    );
  });
});
