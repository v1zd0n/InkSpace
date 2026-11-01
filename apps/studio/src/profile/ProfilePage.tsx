import { announce } from '@ssb/a11y';
import { type RefObject, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Form, Link, useActionData, useNavigation } from 'react-router';

import { Avatar } from '../components/Avatar';
import { PageHeading } from '../components/PageHeading';
import { TextField } from '../components/TextField';
import { useDocumentTitle } from '../components/useDocumentTitle';
import { paths } from '../paths';
import { useSessionStore } from '../session/sessionStore';
import {
  bioMax,
  type ProfileField,
  type profileAction,
  type ProfileFormResult,
  type ProfileIntent,
} from './profileActions';

/** The result of the form with this intent, if the last answer was its. */
function useResult(intent: ProfileIntent): ProfileFormResult | undefined {
  const result = useActionData<typeof profileAction>();
  return result?.intent === intent ? result : undefined;
}

/** Says what was saved, once, and focuses the first wrong field of a failed form. */
function useAfterSubmit(
  result: ProfileFormResult | undefined,
  formRef: RefObject<HTMLElement | null>,
  saved: string,
) {
  useEffect(() => {
    if (!result) return;
    if (result.ok) announce(saved);
    else formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [result, formRef, saved]);
}

function useError(result: ProfileFormResult | undefined) {
  const { t } = useTranslation();
  return (field: ProfileField): string | undefined => {
    const key = result?.fieldErrors?.[field];
    return key && t(key);
  };
}

function FormProblem({ result }: { result: ProfileFormResult | undefined }) {
  const { t } = useTranslation();
  if (!result?.formError) return null;
  return (
    <p role="alert" className="form-alert">
      {t(result.formError)}
    </p>
  );
}

function PictureSection() {
  const { t } = useTranslation();
  const user = useSessionStore((state) => state.user);
  const profile = useSessionStore((state) => state.profile);
  const result = useResult('picture');
  const removed = useResult('remove-picture');
  const formRef = useRef<HTMLFormElement>(null);
  const error = useError(result);
  const id = useId();
  useAfterSubmit(result, formRef, t('profile.picture.saved'));
  useAfterSubmit(removed, formRef, t('profile.picture.removed'));
  if (!user || !profile) return null;
  const errorText = error('picture');

  return (
    <section className="profile-section" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{t('profile.picture.title')}</h2>
      <div className="profile-picture">
        <Avatar
          name={user.name}
          path={profile.avatarPath}
          size="large"
          alt={profile.avatarPath ? t('profile.picture.alt') : t('profile.picture.none')}
        />
        <div>
          <Form method="post" encType="multipart/form-data" ref={formRef} className="form">
            <input type="hidden" name="intent" value="picture" />
            <div className="field">
              <label htmlFor={`${id}-file`} className="field__label">
                {t('profile.picture.choose')}
              </label>
              <p id={`${id}-hint`} className="field__hint">
                {t('profile.picture.hint')}
              </p>
              <input
                id={`${id}-file`}
                name="picture"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                aria-describedby={[`${id}-hint`, errorText && `${id}-error`]
                  .filter(Boolean)
                  .join(' ')}
                aria-invalid={errorText ? true : undefined}
                className="field__input"
              />
              {errorText && (
                <p id={`${id}-error`} className="field__error">
                  {errorText}
                </p>
              )}
            </div>
            <button type="submit" className="button button--primary">
              {t('profile.picture.save')}
            </button>
          </Form>
          {profile.avatarPath && (
            <Form method="post">
              <input type="hidden" name="intent" value="remove-picture" />
              <button type="submit" className="button button--ghost">
                {t('profile.picture.remove')}
              </button>
            </Form>
          )}
        </div>
      </div>
    </section>
  );
}

function DetailsSection() {
  const { t } = useTranslation();
  const profile = useSessionStore((state) => state.profile);
  const result = useResult('details');
  const formRef = useRef<HTMLFormElement>(null);
  const error = useError(result);
  const id = useId();
  const [bio, setBio] = useState(profile?.bio ?? '');
  const submitting = useNavigation().formData?.get('intent') === 'details';
  useAfterSubmit(result, formRef, t('profile.details.saved'));
  if (!profile) return null;
  const bioError = error('bio');

  return (
    <section className="profile-section" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{t('profile.details.title')}</h2>
      <FormProblem result={result} />
      <Form method="post" ref={formRef} className="form" noValidate>
        <input type="hidden" name="intent" value="details" />
        <TextField
          name="name"
          label={t('auth.fields.name')}
          autoComplete="name"
          required
          defaultValue={profile.displayName}
          error={error('name')}
        />
        <TextField
          name="username"
          label={t('auth.fields.username')}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          hint={t('auth.fields.usernameHint')}
          defaultValue={profile.username}
          error={error('username')}
        />
        <div className="field">
          <label htmlFor={`${id}-bio`} className="field__label">
            {t('profile.details.bio')}
          </label>
          <p id={`${id}-bio-hint`} className="field__hint">
            {t('profile.details.bioHint', { count: bio.length, max: bioMax })}
          </p>
          <textarea
            id={`${id}-bio`}
            name="bio"
            rows={3}
            maxLength={bioMax}
            value={bio}
            onChange={(event) => setBio(event.target.value)}
            aria-describedby={[`${id}-bio-hint`, bioError && `${id}-bio-error`]
              .filter(Boolean)
              .join(' ')}
            aria-invalid={bioError ? true : undefined}
            className="field__input"
          />
          {bioError && (
            <p id={`${id}-bio-error`} className="field__error">
              {bioError}
            </p>
          )}
        </div>
        <div className="field field--check">
          <input
            id={`${id}-online`}
            name="showOnline"
            type="checkbox"
            defaultChecked={profile.showOnline}
          />
          <label htmlFor={`${id}-online`}>{t('profile.details.showOnline')}</label>
        </div>
        <button type="submit" className="button button--primary">
          {submitting ? t('profile.details.saving') : t('profile.details.save')}
        </button>
      </Form>
    </section>
  );
}

function PasswordSection() {
  const { t } = useTranslation();
  const result = useResult('password');
  const formRef = useRef<HTMLFormElement>(null);
  const error = useError(result);
  const id = useId();
  useAfterSubmit(result, formRef, t('profile.password.saved'));

  return (
    <section className="profile-section" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{t('profile.password.title')}</h2>
      <p className="profile-section__intro">{t('profile.password.intro')}</p>
      <FormProblem result={result} />
      {/* A new form after each save, so the typed password does not stay in it. */}
      <Form
        method="post"
        ref={formRef}
        className="form"
        noValidate
        key={result?.ok ? 'saved' : 'open'}
      >
        <input type="hidden" name="intent" value="password" />
        <TextField
          name="password"
          type="password"
          label={t('auth.fields.newPassword')}
          autoComplete="new-password"
          required
          hint={t('auth.fields.newPasswordHint')}
          error={error('password')}
        />
        <button type="submit" className="button">
          {t('profile.password.save')}
        </button>
      </Form>
    </section>
  );
}

function DeleteSection() {
  const { t } = useTranslation();
  const profile = useSessionStore((state) => state.profile);
  const result = useResult('delete');
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const error = useError(result);
  const id = useId();
  useAfterSubmit(result, formRef, '');
  if (!profile) return null;

  const close = () => {
    dialogRef.current?.close();
    openerRef.current?.focus();
  };

  return (
    <section className="profile-section profile-section--danger" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{t('profile.delete.title')}</h2>
      <p className="profile-section__intro">{t('profile.delete.intro')}</p>
      <button
        ref={openerRef}
        type="button"
        className="button button--danger"
        aria-haspopup="dialog"
        onClick={() => dialogRef.current?.showModal()}
      >
        {t('profile.delete.open')}
      </button>
      <dialog
        ref={dialogRef}
        className="profile-dialog"
        aria-labelledby={`${id}-dialog-title`}
        aria-describedby={`${id}-dialog-text`}
        // Escape closes it like the "Cancel" button, and the focus goes back to the button.
        onCancel={(event) => {
          event.preventDefault();
          close();
        }}
      >
        <h3 id={`${id}-dialog-title`}>{t('profile.delete.confirmTitle')}</h3>
        <p id={`${id}-dialog-text`}>{t('profile.delete.confirmText')}</p>
        <Form method="post" ref={formRef} className="form" noValidate>
          <input type="hidden" name="intent" value="delete" />
          <TextField
            name="confirm"
            label={t('profile.delete.confirmLabel', { username: profile.username })}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            required
            error={error('confirm')}
          />
          <FormProblem result={result} />
          <div className="profile-dialog__buttons">
            <button type="submit" className="button button--danger">
              {t('profile.delete.confirm')}
            </button>
            <button type="button" className="button" onClick={close}>
              {t('profile.delete.cancel')}
            </button>
          </div>
        </Form>
      </dialog>
    </section>
  );
}

/** /profile: the signed-in person's profile, their password and their account. */
export function ProfilePage() {
  const { t } = useTranslation();
  const user = useSessionStore((state) => state.user);
  const profile = useSessionStore((state) => state.profile);
  useDocumentTitle(t('profile.title'));

  return (
    <div className="profile-page">
      <PageHeading>{t('profile.title')}</PageHeading>
      {!user || !profile ? (
        <p role="alert" className="form-alert">
          {t('profile.notReady')}
        </p>
      ) : (
        <>
          <p className="profile-page__who">
            {t('profile.who', { username: profile.username, email: user.email })}{' '}
            <Link to={paths.person(profile.username)}>{t('profile.seePublic')}</Link>
          </p>
          <PictureSection />
          <DetailsSection />
          <PasswordSection />
          <DeleteSection />
        </>
      )}
    </div>
  );
}
