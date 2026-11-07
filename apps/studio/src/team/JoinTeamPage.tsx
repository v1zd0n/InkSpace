import { useTranslation } from 'react-i18next';
import { Form, Link, useActionData, useLoaderData, useNavigation } from 'react-router';

import { PageHeading } from '../components/PageHeading';
import { useDocumentTitle } from '../components/useDocumentTitle';
import { paths } from '../paths';
import type { joinTeamAction, joinTeamLoader } from './joinTeam';

/**
 * /join/:token: the link of an e-mail that invites someone to work on a site. It says which
 * site, with which role and from whom, and joins with one button.
 */
export function JoinTeamPage() {
  const { t } = useTranslation();
  const { invitation } = useLoaderData<typeof joinTeamLoader>();
  const result = useActionData<typeof joinTeamAction>();
  const joining = useNavigation().state === 'submitting';
  useDocumentTitle(
    invitation
      ? t('team.join.title', { site: invitation.projectName })
      : t('team.join.missingTitle'),
  );

  if (!invitation) {
    return (
      <div className="join-team">
        <PageHeading>{t('team.join.missingTitle')}</PageHeading>
        <p>{t('team.join.missing')}</p>
        <p>
          <Link to={paths.projects}>{t('team.join.toProjects')}</Link>
        </p>
      </div>
    );
  }

  const role = t(`manage.team.roles.${invitation.role}`);
  return (
    <div className="join-team">
      <PageHeading>{t('team.join.title', { site: invitation.projectName })}</PageHeading>
      <p>
        {invitation.invitedBy
          ? t('team.join.intro', { name: invitation.invitedBy, role })
          : t('team.join.introNoName', { role })}
      </p>
      <p>{t(`team.join.can.${invitation.role}`)}</p>
      {result?.problem && (
        <p role="alert" className="form-alert">
          {t(`team.join.problems.${result.problem}`)}
        </p>
      )}
      <Form method="post">
        <button type="submit" className="button button--primary" disabled={joining}>
          {joining ? t('team.join.accepting') : t('team.join.accept')}
        </button>
      </Form>
    </div>
  );
}
