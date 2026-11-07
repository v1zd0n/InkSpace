import { announce } from '@ssb/a11y';
import { type ActionFunctionArgs, type LoaderFunctionArgs, redirect } from 'react-router';

import { ApiError } from '../api/client';
import { acceptInvitation, getInvitation, type InvitationDetails } from '../api/manage';
import { i18n } from '../i18n';
import { paths } from '../paths';

/** A link that is unknown, was used or was cancelled: the API answers 404 for all of them. */
const isGone = (error: unknown) => error instanceof ApiError && error.status === 404;

/** /join/:token: what the invitation offers, or null when the link no longer works. */
export async function joinTeamLoader({
  params,
}: LoaderFunctionArgs): Promise<{ invitation: InvitationDetails | null }> {
  try {
    return { invitation: await getInvitation(params.token ?? '') };
  } catch (error) {
    if (isGone(error)) return { invitation: null };
    throw error;
  }
}

/** Accepting: join the team, then straight to the site in the editor. */
export async function joinTeamAction({ params }: ActionFunctionArgs) {
  let joined;
  try {
    joined = await acceptInvitation(params.token ?? '');
  } catch (error) {
    if (isGone(error)) return { problem: 'gone' as const };
    return { problem: 'unexpected' as const };
  }
  announce(i18n.t('team.join.joined'));
  throw redirect(paths.editor(joined.projectId));
}
