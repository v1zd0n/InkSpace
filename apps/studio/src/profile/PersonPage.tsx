import { useTranslation } from 'react-i18next';
import { Link, type LoaderFunctionArgs, useLoaderData } from 'react-router';

import { Avatar } from '../components/Avatar';
import { PageHeading } from '../components/PageHeading';
import { useDocumentTitle } from '../components/useDocumentTitle';
import { FriendshipButton, RelationActions } from '../friends/RelationActions';
import { paths } from '../paths';
import { useSessionStore } from '../session/sessionStore';
import { publicProfile } from '../supabase/profile';

export async function personLoader({ params }: LoaderFunctionArgs) {
  return { person: await publicProfile(params.username ?? '') };
}

/** /u/:username: someone's public profile – their picture, name, username and a few words. */
export function PersonPage() {
  const { t } = useTranslation();
  const { person } = useLoaderData<typeof personLoader>();
  const me = useSessionStore((state) => state.user);
  useDocumentTitle(person ? person.displayName : t('person.missingTitle'));

  if (!person) {
    return (
      <div className="person-page">
        <PageHeading>{t('person.missingTitle')}</PageHeading>
        <p>{t('person.missing')}</p>
      </div>
    );
  }

  return (
    <div className="person-page">
      <div className="person-page__card">
        <Avatar name={person.displayName} path={person.avatarPath} size="large" />
        <div>
          <PageHeading>{person.displayName}</PageHeading>
          <p className="person-page__username">@{person.username}</p>
        </div>
      </div>
      {person.bio ? (
        <p className="person-page__bio">{person.bio}</p>
      ) : (
        <p className="person-page__bio person-page__bio--empty">{t('person.noBio')}</p>
      )}
      {me?.id === person.id ? (
        <p>
          <Link to={paths.profile}>{t('person.editOwn')}</Link>
        </p>
      ) : (
        person.relation && (
          <div className="person-page__actions">
            <RelationActions person={person} relation={person.relation} />
            {person.relation !== 'blocked' && (
              <FriendshipButton
                person={person}
                intent="block"
                variant="ghost"
                label={t('friends.actions.block')}
                named={t('friends.actions.blockNamed', { name: person.displayName })}
              />
            )}
          </div>
        )
      )}
    </div>
  );
}
