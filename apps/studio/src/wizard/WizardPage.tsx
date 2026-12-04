import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  CalendarDays,
  FilePlus,
  HeartHandshake,
  Newspaper,
  type LucideIcon,
  Paintbrush,
  Sparkles,
  Store,
  UserRound,
} from 'lucide-react';
import { type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { z } from 'zod';

import { PageHeading } from '../components/PageHeading';
import { readDrawingConnection } from '../editor/assistant/drawingAgent';
import { useDocumentTitle } from '../components/useDocumentTitle';
import { paths } from '../paths';
import { readStorage, safeSessionStorage, writeStorage } from '../utils/storage';
import {
  buildBlocks,
  defaultAnswers,
  isEmail,
  type Purpose,
  purposes,
  templateFor,
  type WizardAnswers,
  withPurpose,
} from './buildSite';
import { createSite } from './createSite';
import { MyTemplates } from './MyTemplates';
import { templateBriefs } from './templateBrief';
import { queueTemplateArt } from './templateArt';
import { keepTemplatePainting, templateArtSlots } from './templatePictures';

export const wizardSteps = [
  'purpose',
  'name',
  'about',
  'photo',
  'sections',
  'contact',
  'review',
] as const;
export type WizardStep = (typeof wizardSteps)[number];
/** The questions; the last step only shows the answers once more. */
const questionCount = wizardSteps.length - 1;

const purposeIcons: Record<(typeof purposes)[number], LucideIcon> = {
  blog: Newspaper,
  portfolio: Briefcase,
  business: Store,
  organisation: HeartHandshake,
  event: CalendarDays,
  personal: UserRound,
  shop: Store,
};

const draftKey = 'ssb.wizard.answers';

/** Answers kept while the tab is open, so a reload does not lose them. */
function readDraft(): WizardAnswers | null {
  const text = readStorage(safeSessionStorage(), draftKey);
  if (!text) return null;
  try {
    const value = JSON.parse(text) as Partial<WizardAnswers>;
    if (!purposes.includes(value.purpose as (typeof purposes)[number])) return null;
    // The colours always come with the template (they are changed later, in the editor).
    const purpose = value.purpose as Purpose;
    return {
      ...defaultAnswers(),
      ...value,
      palette: templateFor(purpose).palette,
    } as WizardAnswers;
  } catch {
    return null;
  }
}

type Problems = Partial<Record<'name' | 'photoAlt' | 'email' | 'about' | 'start', string>>;

/** What is missing or wrong on a step, in words, by field. */
export function stepProblems(step: WizardStep, answers: WizardAnswers): Problems {
  const problems: Problems = {};
  if (step === 'name' && !answers.name.trim()) problems.name = 'wizard.errors.name';
  if (step === 'name' && answers.name.trim().length > 80) problems.name = 'wizard.errors.nameLong';
  if (step === 'about' && answers.about.length > 1000) problems.about = 'wizard.errors.aboutLong';
  const start = answers.purpose === 'event' ? answers.brief?.start?.trim() : undefined;
  if (step === 'about' && start && !z.iso.datetime({ offset: true }).safeParse(start).success) {
    problems.start = 'wizard.countdownInvalid';
  }
  if (step === 'photo' && answers.photo?.src.trim() && !answers.photo.alt.trim()) {
    problems.photoAlt = 'wizard.errors.photoAlt';
  }
  if (step === 'contact' && answers.contact && !isEmail(answers.email)) {
    problems.email = 'wizard.errors.email';
  }
  return problems;
}

interface FieldProps {
  id: string;
  label: string;
  hint?: string;
  error?: string | undefined;
  value: string;
  onChange(value: string): void;
  multiline?: boolean;
  type?: 'text' | 'email' | 'url';
  autoComplete?: string;
}

/** A labelled, controlled field with its hint and error tied to it. */
function Field({
  id,
  label,
  hint,
  error,
  value,
  onChange,
  multiline,
  type = 'text',
  autoComplete,
}: FieldProps) {
  const describedBy =
    [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  const common = {
    id,
    value,
    className: 'field__input',
    'aria-invalid': error ? true : undefined,
    'aria-describedby': describedBy,
    onChange: (event: { target: { value: string } }) => onChange(event.target.value),
  };
  return (
    <div className="field">
      <label htmlFor={id} className="field__label">
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="field__hint">
          {hint}
        </p>
      )}
      {multiline ? (
        <textarea {...common} rows={5} />
      ) : (
        <input {...common} type={type} autoComplete={autoComplete ?? 'off'} />
      )}
      {error && (
        <p id={`${id}-error`} className="field__error">
          {error}
        </p>
      )}
    </div>
  );
}

/** A big choice: a radio button or a checkbox drawn as a card, with a title and a sentence. */
function ChoiceCard({
  type,
  name,
  checked,
  onChange,
  icon,
  title,
  text,
}: {
  type: 'radio' | 'checkbox';
  name: string;
  checked: boolean;
  onChange(): void;
  icon?: ReactNode;
  title: string;
  text?: string;
}) {
  return (
    <label className="choice-card">
      <input
        type={type}
        name={name}
        checked={checked}
        onChange={onChange}
        className="choice-card__input"
      />
      <span className="choice-card__body">
        {icon && <span className="choice-card__icon">{icon}</span>}
        <span className="choice-card__title">{title}</span>
        {text && <span className="choice-card__text">{text}</span>}
      </span>
    </label>
  );
}

/**
 * The guided wizard (A16): one question per screen, big choices, "Step 3 of 7", Back on every
 * step and no time limits. The answers stay in the tab (sessionStorage) until the site is made;
 * then the template and the answers become the site through operations.
 */
export function WizardPage() {
  const { t, i18n } = useTranslation();
  useDocumentTitle(t('wizard.title'));
  const navigate = useNavigate();
  const [answers, setAnswers] = useState<WizardAnswers>(() => readDraft() ?? defaultAnswers());
  const [stepIndex, setStepIndex] = useState(0);
  const [problems, setProblems] = useState<Problems>({});
  const [state, setState] = useState<'idle' | 'creating' | 'failed'>('idle');
  const pendingProject = useRef<{ id?: string; homeId?: string }>({});
  const pendingBlank = useRef<{ id?: string; homeId?: string }>({});
  const questionRef = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const ids = useId();
  const id = (name: string) => `${ids}-${name}`;
  const step = wizardSteps[stepIndex]!;
  const template = templateFor(answers.purpose);
  // Whether the snail can paint (a text model and AI Horde): then it offers to paint the
  // template's pictures again, for this site only, once it is made.
  const [snailPaints, setSnailPaints] = useState(false);
  const [paintForSite, setPaintForSite] = useState(true);
  const offerPainting = snailPaints && template.blocks.length > 0 && !!answers.about.trim();

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 5000);
    void readDrawingConnection(controller.signal)
      .then((connection) =>
        setSnailPaints(connection.state === 'ready' && connection.image === 'configured'),
      )
      .catch(() => setSnailPaints(false))
      .finally(() => window.clearTimeout(timeout));
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, []);

  useEffect(() => {
    writeStorage(safeSessionStorage(), draftKey, JSON.stringify(answers));
  }, [answers]);

  // Every new step puts focus on its question (not the first one: the page heading has it).
  useEffect(() => {
    if (!moved.current) return;
    questionRef.current?.focus();
  }, [stepIndex]);

  const update = (patch: Partial<WizardAnswers>) =>
    setAnswers((current) => ({ ...current, ...patch }));
  const goTo = (index: number) => {
    moved.current = true;
    setProblems({});
    setStepIndex(index);
  };

  const create = async () => {
    setState('creating');
    try {
      const projectId = await createSite(
        answers,
        t('wizard.fallbackAbout'),
        undefined,
        pendingProject.current,
      );
      writeStorage(safeSessionStorage(), draftKey, '');
      const slots =
        offerPainting && paintForSite
          ? templateArtSlots(buildBlocks(answers, t('wizard.fallbackAbout')), answers)
          : [];
      if (slots.length) {
        // The site is made with the template's pictures; the snail paints them again in the
        // editor, in front of people, one by one.
        keepTemplatePainting(projectId, slots);
        await navigate(`${paths.editor(projectId)}?mode=blocks&snail=paint`, { replace: true });
        return;
      }
      if (pendingProject.current.homeId)
        queueTemplateArt(projectId, pendingProject.current.homeId, answers);
      await navigate(`${paths.editor(projectId)}?mode=blocks`, { replace: true });
    } catch {
      setState('failed');
    }
  };

  /** A blank site: no template and no questions – an empty page, straight in the editor. */
  const createBlank = async () => {
    setState('creating');
    try {
      const blank = { ...defaultAnswers('blank'), name: t('wizard.blank.name') };
      const projectId = await createSite(
        blank,
        t('wizard.fallbackAbout'),
        undefined,
        pendingBlank.current,
      );
      await navigate(`${paths.editor(projectId)}?mode=blocks`, { replace: true });
    } catch {
      setState('failed');
    }
  };

  const next = (event: FormEvent) => {
    event.preventDefault();
    const found = stepProblems(step, answers);
    setProblems(found);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(id(first))?.focus();
      return;
    }
    if (step === 'review') void create();
    else goTo(stepIndex + 1);
  };

  const question = t(`wizard.steps.${step}.question`);
  const errorOf = (key: keyof Problems) => {
    const problem = problems[key];
    return problem ? t(problem as 'wizard.errors.name') : undefined;
  };

  const purposeName = (purpose: Purpose) =>
    purpose === 'blank' ? t('wizard.blank.title') : t(`wizard.purposes.${purpose}.title`);
  const sectionName = (section: string) =>
    t(`wizard.sections.${template.id}.${section}` as 'wizard.sections.blog.posts');

  const review: { step: WizardStep; answer: string }[] = [
    { step: 'purpose', answer: purposeName(answers.purpose) },
    { step: 'name', answer: answers.name.trim() },
    { step: 'about', answer: answers.about.trim() || t('wizard.review.later') },
    {
      step: 'photo',
      answer: answers.photo?.src.trim() ? answers.photo.alt.trim() : t('wizard.review.noPhoto'),
    },
    {
      step: 'sections',
      answer: answers.sections.map(sectionName).join(', ') || t('wizard.review.noSections'),
    },
    {
      step: 'contact',
      answer: answers.contact
        ? t('wizard.review.contactTo', { email: answers.email.trim() })
        : t('wizard.review.noContact'),
    },
  ];

  return (
    <div className="wizard">
      <div className="wizard__card enter">
        <p className="eyebrow">
          <Sparkles className="icon" aria-hidden="true" />
          {t('wizard.eyebrow')}
        </p>
        <PageHeading>{t('wizard.title')}</PageHeading>

        {stepIndex === 0 && (
          <>
            <button
              type="button"
              className="wizard__blank"
              disabled={state === 'creating'}
              onClick={() => void createBlank()}
            >
              <span className="wizard__blank-icon" aria-hidden="true">
                <FilePlus className="icon" />
              </span>
              <span className="wizard__blank-words">
                <span className="wizard__blank-title">{t('wizard.blank.title')}</span>
                <span className="wizard__blank-text">{t('wizard.blank.text')}</span>
              </span>
            </button>
            <MyTemplates />
            <p className="wizard__or hand">{t('wizard.blank.or')}</p>
          </>
        )}

        <div className="wizard__progress">
          <p id={id('progress')} className="wizard__progress-text">
            {step === 'review'
              ? t('wizard.progressReview')
              : t('wizard.progress', { step: stepIndex + 1, total: questionCount })}
          </p>
          <progress
            className="wizard__progress-bar"
            value={stepIndex + 1}
            max={wizardSteps.length}
            aria-labelledby={id('progress')}
          />
        </div>

        <form noValidate onSubmit={next} aria-labelledby={id('question')} className="wizard__form">
          <h2 id={id('question')} ref={questionRef} tabIndex={-1} className="wizard__question">
            {question}
          </h2>
          <p className="wizard__hint">{t(`wizard.steps.${step}.hint`)}</p>

          {step === 'purpose' && (
            <fieldset className="choice-grid">
              <legend className="visually-hidden">{question}</legend>
              {purposes.map((purpose) => {
                const Icon = purposeIcons[purpose];
                return (
                  <ChoiceCard
                    key={purpose}
                    type="radio"
                    name={id('purpose')}
                    checked={answers.purpose === purpose}
                    onChange={() => setAnswers((current) => withPurpose(current, purpose))}
                    icon={<Icon className="icon" aria-hidden="true" />}
                    title={purposeName(purpose)}
                    text={t(`wizard.purposes.${purpose}.text`)}
                  />
                );
              })}
            </fieldset>
          )}

          {step === 'name' && (
            <Field
              id={id('name')}
              label={t('wizard.fields.name')}
              hint={t('wizard.fields.nameHint')}
              error={errorOf('name')}
              value={answers.name}
              onChange={(name) => update({ name })}
              autoComplete="organization"
            />
          )}

          {step === 'about' && (
            <>
              <Field
                id={id('about')}
                label={t('wizard.fields.about')}
                hint={t('wizard.fields.aboutHint')}
                error={errorOf('about')}
                value={answers.about}
                onChange={(about) => update({ about })}
                multiline
              />
              {answers.purpose !== 'blank' &&
                templateBriefs[answers.purpose].questions.map(([key, bg, en]) => (
                  <Field
                    key={key}
                    id={id(key)}
                    label={i18n.language === 'en' ? en : bg}
                    multiline={key === 'programme' || key === 'work'}
                    {...(key === 'programme'
                      ? {
                          hint: t('wizard.programmeHint'),
                        }
                      : {})}
                    {...(key === 'start' ? { hint: t('wizard.countdownHint') } : {})}
                    error={key === 'start' ? errorOf('start') : undefined}
                    value={answers.brief?.[key] ?? ''}
                    onChange={(value) =>
                      update({
                        brief: { ...answers.brief, [key]: value.slice(0, 300) },
                      })
                    }
                  />
                ))}
            </>
          )}

          {step === 'photo' && (
            <>
              <Field
                id={id('photoSrc')}
                label={t('wizard.fields.photo')}
                hint={t('wizard.fields.photoHint')}
                value={answers.photo?.src ?? ''}
                onChange={(src) => update({ photo: { src, alt: answers.photo?.alt ?? '' } })}
                type="url"
              />
              <Field
                id={id('photoAlt')}
                label={t('wizard.fields.photoAlt')}
                hint={t('wizard.fields.photoAltHint')}
                error={errorOf('photoAlt')}
                value={answers.photo?.alt ?? ''}
                onChange={(alt) => update({ photo: { src: answers.photo?.src ?? '', alt } })}
              />
            </>
          )}

          {step === 'sections' && (
            <fieldset className="choice-grid choice-grid--two">
              <legend className="visually-hidden">{question}</legend>
              {template.sections.map((section) => (
                <ChoiceCard
                  key={section}
                  type="checkbox"
                  name={id('sections')}
                  checked={answers.sections.includes(section)}
                  onChange={() =>
                    update({
                      sections: answers.sections.includes(section)
                        ? answers.sections.filter((item) => item !== section)
                        : template.sections.filter(
                            (item) => item === section || answers.sections.includes(item),
                          ),
                    })
                  }
                  title={sectionName(section)}
                />
              ))}
            </fieldset>
          )}

          {step === 'contact' && (
            <>
              <fieldset className="choice-grid choice-grid--two">
                <legend className="visually-hidden">{question}</legend>
                <ChoiceCard
                  type="radio"
                  name={id('contact')}
                  checked={answers.contact}
                  onChange={() => update({ contact: true })}
                  title={t('wizard.fields.contactYes')}
                  text={t('wizard.fields.contactYesText')}
                />
                <ChoiceCard
                  type="radio"
                  name={id('contact')}
                  checked={!answers.contact}
                  onChange={() => update({ contact: false })}
                  title={t('wizard.fields.contactNo')}
                  text={t('wizard.fields.contactNoText')}
                />
              </fieldset>
              {answers.contact && (
                <Field
                  id={id('email')}
                  label={t('wizard.fields.email')}
                  hint={t('wizard.fields.emailHint')}
                  error={errorOf('email')}
                  value={answers.email}
                  onChange={(email) => update({ email })}
                  type="email"
                  autoComplete="email"
                />
              )}
            </>
          )}

          {step === 'review' && (
            <dl className="wizard__review">
              {review.map((row) => (
                <div key={row.step} className="wizard__review-row">
                  <dt>{t(`wizard.steps.${row.step}.short`)}</dt>
                  <dd>{row.answer}</dd>
                  <dd>
                    <button
                      type="button"
                      className="button button--small button--ghost"
                      aria-label={t('wizard.review.change', {
                        what: t(`wizard.steps.${row.step}.short`),
                      })}
                      onClick={() => goTo(wizardSteps.indexOf(row.step))}
                    >
                      {t('wizard.review.changeShort')}
                    </button>
                  </dd>
                </div>
              ))}
            </dl>
          )}
          {step === 'review' && offerPainting && (
            <div className="choice-grid">
              <ChoiceCard
                type="checkbox"
                name={id('paint')}
                checked={paintForSite}
                onChange={() => setPaintForSite((value) => !value)}
                icon={<Paintbrush className="icon" aria-hidden="true" />}
                title={t('wizard.paint.title')}
                text={t('wizard.paint.text')}
              />
            </div>
          )}

          {state === 'creating' && (
            <p role="status" className="wizard__status">
              {t('wizard.creating')}
            </p>
          )}
          {state === 'failed' && (
            <p role="alert" className="wizard__error">
              {t('wizard.failed')}
            </p>
          )}

          <div className="wizard__actions">
            {stepIndex === 0 ? (
              <Link to={paths.projects} className="button button--large">
                <ArrowLeft className="icon" aria-hidden="true" />
                {t('wizard.cancel')}
              </Link>
            ) : (
              <button
                type="button"
                className="button button--large"
                disabled={state === 'creating'}
                onClick={() => goTo(stepIndex - 1)}
              >
                <ArrowLeft className="icon" aria-hidden="true" />
                {t('wizard.back')}
              </button>
            )}
            <button
              type="submit"
              className="button button--primary button--large"
              disabled={state === 'creating'}
            >
              {step === 'review' ? t('wizard.create') : t('wizard.next')}
              <ArrowRight className="icon" aria-hidden="true" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
