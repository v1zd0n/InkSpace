import { LogOut } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Form, NavLink } from 'react-router';

import { Avatar } from '../components/Avatar';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { useFocusWrap } from '../components/useFocusWrap';
import { DisplaySettingsButton } from '../display/DisplaySettings';
import { picture } from '../landing/art';
import { paths } from '../paths';
import { InstallButton } from '../pwa/InstallButton';
import { useSessionStore } from '../session/sessionStore';

export { initials } from '../components/Avatar';

/** A part of the page the menu can go to: the id of its element and its name. */
export interface MenuChapter {
  id: string;
  label: string;
}

/**
 * The menu of every page outside the editor: a pad of sticky notes in the corner of the desk
 * instead of a bar. It opens a sheet (a native modal dialog) with who is logged in, the chapters
 * of the page, the pages, the accessibility settings, the language and the way in or out. Focus
 * moves in and stays inside; Escape, "Затвори" or a click beside the sheet return it to the pad; a chapter gets focus when
 * chosen, so a screen reader says where the reader is; going to another page leaves focus to that
 * page's heading.
 */
export function DeskMenu({ chapters }: { chapters?: readonly MenuChapter[] }) {
  const { t } = useTranslation();
  const user = useSessionStore((state) => state.user);
  const profile = useSessionStore((state) => state.profile);
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const targetRef = useRef<string | null>(null);
  const leavingRef = useRef(false);
  const titleId = useId();
  const pad = picture('menu-pad');
  useFocusWrap(dialogRef, open);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      openerRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.showModal();
      dialog.querySelector<HTMLElement>('a, button')?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
      const target = targetRef.current ? document.getElementById(targetRef.current) : null;
      if (target) target.focus();
      else if (!leavingRef.current && openerRef.current?.isConnected) openerRef.current.focus();
      targetRef.current = null;
      leavingRef.current = false;
      openerRef.current = null;
    }
  }, [open]);

  // A click beside the sheet (on the dimmed page: the dialog itself, not what is in it) closes
  // the menu – only when the press began there too, so selecting text in the menu and letting
  // go beside it does not.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    let pressedBeside = false;
    const press = (event: PointerEvent) => {
      pressedBeside = event.target === dialog;
    };
    const click = (event: MouseEvent) => {
      if (event.target === dialog && pressedBeside) setOpen(false);
      pressedBeside = false;
    };
    dialog.addEventListener('pointerdown', press);
    dialog.addEventListener('click', click);
    return () => {
      dialog.removeEventListener('pointerdown', press);
      dialog.removeEventListener('click', click);
    };
  }, []);

  /** Going to another page: close, and let that page put focus on its heading. */
  const leave = () => {
    leavingRef.current = true;
    setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        className={pad ? 'desk-pad desk-pad--picture' : 'desk-pad'}
        aria-haspopup="dialog"
        aria-label={t('desk.menu.label')}
        onClick={() => setOpen(true)}
      >
        {pad && <img className="desk-pad__picture" src={pad} alt="" />}
        <span className="desk-pad__text">{t('desk.menu.open')}</span>
        <span className="desk-pad__lines" aria-hidden="true" />
      </button>
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        className="desk-menu"
        onCancel={(event) => {
          // Escape in a dialog opened from the menu (the settings) closes only that dialog.
          if (event.target !== event.currentTarget) return;
          event.preventDefault();
          setOpen(false);
        }}
      >
        <div className="desk-menu__sheet">
          <h2 id={titleId} className="desk-menu__title">
            {t('desk.menu.title')}
          </h2>

          {user && (
            <p className="desk-menu__user">
              <Avatar name={user.name} path={profile?.avatarPath ?? null} />
              {t('nav.signedInAs', { name: user.name })}
            </p>
          )}

          {chapters && (
            <nav className="desk-menu__group" aria-label={t('desk.menu.chapters')}>
              <h3 className="desk-menu__heading">{t('desk.menu.chapters')}</h3>
              <ol className="desk-menu__chapters">
                {chapters.map((chapter, index) => (
                  <li key={chapter.id}>
                    <a
                      href={`#${chapter.id}`}
                      onClick={(event) => {
                        event.preventDefault();
                        targetRef.current = chapter.id;
                        setOpen(false);
                      }}
                    >
                      <span className="desk-menu__no" aria-hidden="true">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      {chapter.label}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          )}

          <nav className="desk-menu__group" aria-label={t('desk.menu.pages')}>
            <h3 className="desk-menu__heading">{t('desk.menu.pages')}</h3>
            <ul className="desk-menu__pages">
              <li>
                <NavLink to={paths.home} end onClick={leave}>
                  {t('desk.menu.home')}
                </NavLink>
              </li>
              {user ? (
                <>
                  <li>
                    <NavLink to={paths.projects} end onClick={leave}>
                      {t('nav.projects')}
                    </NavLink>
                  </li>
                  <li>
                    <NavLink to={paths.newSite} onClick={leave}>
                      {t('nav.newSite')}
                    </NavLink>
                  </li>
                  <li>
                    <NavLink to={paths.friends} onClick={leave}>
                      {t('nav.friends')}
                    </NavLink>
                  </li>
                  <li>
                    <NavLink to={paths.profile} onClick={leave}>
                      {t('nav.profile')}
                    </NavLink>
                  </li>
                </>
              ) : (
                <>
                  <li>
                    <NavLink to={paths.login} onClick={leave}>
                      {t('nav.login')}
                    </NavLink>
                  </li>
                  <li>
                    <NavLink to={paths.register} onClick={leave}>
                      {t('nav.register')}
                    </NavLink>
                  </li>
                </>
              )}
              <li>
                <NavLink to={paths.help} onClick={leave}>
                  {t('nav.help')}
                </NavLink>
              </li>
              <li>
                <NavLink to={paths.accessibility} onClick={leave}>
                  {t('statement.link')}
                </NavLink>
              </li>
              <li>
                <NavLink to={paths.privacy} onClick={leave}>
                  {t('legal.privacyLink')}
                </NavLink>
              </li>
              <li>
                <NavLink to={paths.terms} onClick={leave}>
                  {t('legal.termsLink')}
                </NavLink>
              </li>
            </ul>
          </nav>

          <div className="desk-menu__group desk-menu__settings">
            <h3 className="desk-menu__heading">{t('desk.menu.settings')}</h3>
            <DisplaySettingsButton />
            <LanguageSwitcher />
            <InstallButton />
          </div>

          <div className="desk-menu__end">
            {user && (
              <Form method="post" action={paths.logout} onSubmit={leave}>
                <button type="submit" className="button button--ghost">
                  <LogOut className="icon" aria-hidden="true" />
                  {t('nav.logout')}
                </button>
              </Form>
            )}
            <button type="button" className="button" onClick={() => setOpen(false)}>
              {t('desk.menu.close')}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
