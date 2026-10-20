import { announce } from '@ssb/a11y';
import { X } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

/** At most this many categories per post (the API's limit). */
export const maxCategories = 10;

/** A category added to a list: trimmed, not twice (whatever the capitals), not too many. */
export function addCategory(
  list: readonly string[],
  name: string,
): { list: string[]; problem: 'empty' | 'twice' | 'tooMany' | 'tooLong' | null } {
  const value = name.replace(/\s+/g, ' ').trim();
  if (!value) return { list: [...list], problem: 'empty' };
  if (value.length > 40) return { list: [...list], problem: 'tooLong' };
  if (list.some((item) => item.toLocaleLowerCase() === value.toLocaleLowerCase())) {
    return { list: [...list], problem: 'twice' };
  }
  if (list.length >= maxCategories) return { list: [...list], problem: 'tooMany' };
  return { list: [...list, value], problem: null };
}

interface CategoriesFieldProps {
  value: readonly string[];
  /** Categories of the blog's other posts, offered as the person types. */
  known: readonly string[];
  onChange(next: string[]): void;
}

/**
 * The categories of a post: a field with suggestions from the blog's other posts (Enter or
 * "Добави" adds), and the post's categories as a list, each with a button that removes it.
 */
export function CategoriesField({ value, known, onChange }: CategoriesFieldProps) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const listId = useId();
  const problemId = useId();
  const headingId = useId();

  const add = () => {
    const result = addCategory(value, name);
    if (result.problem) {
      setProblem(t(`blog.categories.problems.${result.problem}`));
      return;
    }
    onChange(result.list);
    announce(t('blog.categories.added', { name: name.trim() }));
    setName('');
    setProblem(null);
  };

  return (
    <section className="post-side__group" aria-labelledby={headingId}>
      <h2 id={headingId} className="post-side__title">
        {t('blog.categories.title')}
      </h2>
      {value.length > 0 ? (
        <ul className="post-categories" aria-label={t('blog.categories.list')}>
          {value.map((category) => (
            <li key={category} className="post-categories__item">
              {category}
              <button
                type="button"
                className="button button--icon button--small"
                aria-label={t('blog.categories.remove', { name: category })}
                onClick={() => {
                  onChange(value.filter((item) => item !== category));
                  announce(t('blog.categories.removed', { name: category }));
                  // Its button goes away; the field for a new one takes the focus.
                  inputRef.current?.focus();
                }}
              >
                <X className="icon" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="post-side__help">{t('blog.categories.none')}</p>
      )}
      <div className="field">
        <label htmlFor={inputId} className="field__label">
          {t('blog.categories.add')}
        </label>
        <div className="post-categories__add">
          <input
            ref={inputRef}
            id={inputId}
            className="field__input"
            list={listId}
            value={name}
            maxLength={40}
            aria-invalid={problem ? true : undefined}
            aria-describedby={problem ? problemId : undefined}
            onChange={(event) => {
              setName(event.target.value);
              setProblem(null);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                add();
              }
            }}
          />
          <button type="button" className="button" onClick={add}>
            {t('blog.categories.addButton')}
          </button>
        </div>
        <datalist id={listId}>
          {known
            .filter((category) => !value.includes(category))
            .map((category) => (
              <option key={category} value={category} />
            ))}
        </datalist>
        {problem && (
          <p id={problemId} className="field__error" role="alert">
            {problem}
          </p>
        )}
      </div>
    </section>
  );
}
