import { announce } from '@ssb/a11y';
import { UserPlus } from 'lucide-react';
import { type FormEvent, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  cancelInvitation,
  changeRole,
  getTeam,
  invite,
  type InviteRole,
  removeMember,
  type TeamMember,
} from '../../api/manage';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useProjectData } from '../../projects/loaders';
import { isEmail } from '../../wizard/buildSite';
import { Loaded, Panel, PanelPart } from '../parts';
import { useApiData } from '../useApiData';

const roles: InviteRole[] = ['editor', 'viewer'];

/** Team: who works on the site and with which role, invitations, and removing people. */
export function TeamPanel() {
  const { t } = useTranslation();
  const { project } = useProjectData();
  const team = useApiData(`team:${project.id}`, () => getTeam(project.id));
  const emailId = useId();
  const roleId = useId();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<InviteRole>('editor');
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState<TeamMember | null>(null);
  const roleName = (value: string) => t(`manage.team.roles.${value as 'owner'}`);

  const sendInvite = async (event: FormEvent) => {
    event.preventDefault();
    if (!isEmail(email)) {
      setError(t('manage.team.emailInvalid'));
      document.getElementById(emailId)?.focus();
      return;
    }
    setError('');
    team.set(await invite(project.id, email.trim(), role));
    announce(t('manage.team.invited', { email: email.trim() }));
    setEmail('');
  };

  return (
    <Panel title={t('manage.team.title')} intro={t('manage.team.intro')}>
      <Loaded data={team}>
        {(value) => (
          <>
            <PanelPart title={t('manage.team.members')}>
              <div className="manage-table-wrap">
                <table className="manage-table">
                  <caption className="visually-hidden">{t('manage.team.members')}</caption>
                  <thead>
                    <tr>
                      <th scope="col">{t('manage.team.name')}</th>
                      <th scope="col">{t('manage.team.email')}</th>
                      <th scope="col">{t('manage.team.role')}</th>
                      <th scope="col">{t('manage.team.action')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {value.members.map((member) => (
                      <tr key={member.id}>
                        <th scope="row">
                          {member.name}
                          {member.you && ` ${t('manage.team.you')}`}
                        </th>
                        <td>{member.email}</td>
                        <td>
                          {member.role === 'owner' ? (
                            t('manage.team.roles.owner')
                          ) : (
                            <select
                              className="field__input field__input--compact"
                              aria-label={t('manage.team.roleOf', { name: member.name })}
                              value={member.role}
                              onChange={(event) => {
                                const next = event.target.value as InviteRole;
                                void changeRole(project.id, member.id, next).then((updated) => {
                                  team.set(updated);
                                  announce(
                                    t('manage.team.roleChanged', {
                                      name: member.name,
                                      role: roleName(next),
                                    }),
                                  );
                                });
                              }}
                            >
                              {roles.map((option) => (
                                <option key={option} value={option}>
                                  {roleName(option)}
                                </option>
                              ))}
                            </select>
                          )}
                        </td>
                        <td>
                          {member.role !== 'owner' && (
                            <button
                              type="button"
                              className="button button--small button--ghost"
                              aria-label={t('manage.team.removeLabel', { name: member.name })}
                              onClick={() => setRemoving(member)}
                            >
                              {t('manage.team.remove')}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="manage-note">{t('manage.team.rolesHelp')}</p>
            </PanelPart>

            <PanelPart title={t('manage.team.invite')}>
              <form
                className="manage-inline-form"
                onSubmit={(event) => void sendInvite(event)}
                noValidate
              >
                <div className="field">
                  <label htmlFor={emailId} className="field__label">
                    {t('manage.team.email')}
                  </label>
                  <input
                    id={emailId}
                    type="email"
                    autoComplete="off"
                    className="field__input"
                    value={email}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? `${emailId}-error` : undefined}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                  {error && (
                    <p id={`${emailId}-error`} className="field__error">
                      {error}
                    </p>
                  )}
                </div>
                <div className="field">
                  <label htmlFor={roleId} className="field__label">
                    {t('manage.team.role')}
                  </label>
                  <select
                    id={roleId}
                    className="field__input"
                    value={role}
                    onChange={(event) => setRole(event.target.value as InviteRole)}
                  >
                    {roles.map((option) => (
                      <option key={option} value={option}>
                        {roleName(option)}
                      </option>
                    ))}
                  </select>
                </div>
                <button type="submit" className="button button--primary">
                  <UserPlus className="icon" aria-hidden="true" />
                  {t('manage.team.send')}
                </button>
              </form>
              {value.invitations.length > 0 && (
                <ul className="manage-list">
                  {value.invitations.map((invitation) => (
                    <li key={invitation.id}>
                      <span>
                        {t('manage.team.invitation', {
                          email: invitation.email,
                          role: roleName(invitation.role),
                        })}
                      </span>
                      <button
                        type="button"
                        className="button button--small button--ghost"
                        aria-label={t('manage.team.cancelLabel', { email: invitation.email })}
                        onClick={() =>
                          void cancelInvitation(project.id, invitation.id).then((updated) => {
                            team.set(updated);
                            announce(t('manage.team.cancelled', { email: invitation.email }));
                          })
                        }
                      >
                        {t('manage.team.cancel')}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </PanelPart>

            <ConfirmDialog
              open={removing !== null}
              title={t('manage.team.removeTitle', { name: removing?.name ?? '' })}
              description={t('manage.team.removeText')}
              confirmLabel={t('manage.team.remove')}
              cancelLabel={t('common.cancel')}
              onConfirm={() => {
                const member = removing;
                setRemoving(null);
                if (!member) return;
                void removeMember(project.id, member.id).then((updated) => {
                  team.set(updated);
                  announce(t('manage.team.removed', { name: member.name }));
                });
              }}
              onCancel={() => setRemoving(null)}
            />
          </>
        )}
      </Loaded>
    </Panel>
  );
}
