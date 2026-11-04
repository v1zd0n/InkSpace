import { announce } from '@ssb/a11y';
import { type ActionFunctionArgs, type LoaderFunctionArgs, redirect } from 'react-router';

import { i18n } from '../i18n';
import type bg from '../i18n/locales/bg.json';
import { paths } from '../paths';
import { ensureSession } from '../session/session';
import {
  acceptInvite,
  blockPerson,
  cancelRequest,
  createInvite,
  FriendsFailure,
  type FriendsProblem,
  inviteInfo,
  myFriendRequests,
  myFriends,
  type Relation,
  removeFriend,
  respondToRequest,
  searchPeople,
  sendFriendRequest,
  unblockPerson,
} from '../supabase/friends';
import { myRooms } from '../supabase/rooms';
import { formText } from '../utils/formData';

/** Translation key of a message of the friends' pages. */
export type FriendsTextKey = `friends.${keyof (typeof bg)['friends']['done']}`;
export type FriendsProblemKey = `friends.problems.${FriendsProblem}`;

export type FriendsIntent =
  'add' | 'accept' | 'decline' | 'cancel' | 'remove' | 'block' | 'unblock' | 'invite';

/** What a friends' form sends back: what is true now, and the words to say. */
export interface FriendsResult {
  intent: FriendsIntent;
  ok: boolean;
  /** Who it was about, by name, for the words. */
  name: string;
  relation?: Relation;
  problem?: FriendsProblem;
  /** A new invite link. */
  invite?: { url: string; expiresAt: string };
}

/** The words that say what a change of a friendship did (or why it did not). */
export function resultText(result: FriendsResult): string {
  const t = i18n.t.bind(i18n);
  const name = result.name;
  if (!result.ok) return t(`friends.problems.${result.problem ?? 'unexpected'}`);
  switch (result.intent) {
    case 'add':
      return result.relation === 'friend'
        ? t('friends.done.accept', { name })
        : t('friends.done.add', { name });
    case 'invite':
      return t('friends.done.invite');
    default:
      return t(`friends.done.${result.intent}`, { name });
  }
}

/** /friends: whom the search found, the friends and the requests. */
export async function friendsLoader({ request }: LoaderFunctionArgs) {
  await ensureSession();
  const query = new URL(request.url).searchParams.get('q')?.trim() ?? '';
  const [found, friends, requests, rooms] = await Promise.all([
    query ? searchPeople(query) : Promise.resolve(null),
    myFriends(),
    myFriendRequests(),
    myRooms(),
  ]);
  return { query, found, friends, requests, rooms };
}

const intents: readonly string[] = [
  'add',
  'accept',
  'decline',
  'cancel',
  'remove',
  'block',
  'unblock',
  'invite',
];

/**
 * One change of a friendship, from the friends' page, someone's profile or a notification. It
 * says what it did itself: the button that asked may be gone by then.
 */
export async function friendsAction(args: ActionFunctionArgs): Promise<FriendsResult> {
  const result = await changeFriendship(args);
  announce(resultText(result));
  return result;
}

async function changeFriendship({ request }: ActionFunctionArgs): Promise<FriendsResult> {
  const form = await request.formData();
  const named = formText(form, 'intent');
  const intent: FriendsIntent = intents.includes(named) ? (named as FriendsIntent) : 'add';
  const id = formText(form, 'id');
  const name = formText(form, 'name');
  try {
    switch (intent) {
      case 'add':
        return {
          intent,
          ok: true,
          name,
          relation: await sendFriendRequest(formText(form, 'username')),
        };
      case 'accept':
        return { intent, ok: true, name, relation: await respondToRequest(id, true) };
      case 'decline':
        return { intent, ok: true, name, relation: await respondToRequest(id, false) };
      case 'cancel':
        return { intent, ok: true, name, relation: await cancelRequest(id) };
      case 'remove':
        return { intent, ok: true, name, relation: await removeFriend(id) };
      case 'block':
        return { intent, ok: true, name, relation: await blockPerson(id) };
      case 'unblock':
        return { intent, ok: true, name, relation: await unblockPerson(id) };
      case 'invite': {
        const invite = await createInvite();
        const url = new URL(paths.invite(invite.code), new URL(request.url).origin).href;
        return { intent, ok: true, name, invite: { url, expiresAt: invite.expiresAt } };
      }
    }
  } catch (error) {
    const problem = error instanceof FriendsFailure ? error.problem : 'unexpected';
    return { intent, ok: false, name, problem };
  }
}

/** /invite/:code: who invites, and whether the visitor is signed in to accept. */
export async function inviteLoader({ params }: LoaderFunctionArgs) {
  const code = params.code ?? '';
  const [user, info] = await Promise.all([ensureSession(), inviteInfo(code)]);
  return { code, signedIn: Boolean(user), info };
}

/** Accepting an invite link: friends at once, then on to the friends. */
export async function inviteAction({ params }: ActionFunctionArgs) {
  try {
    const inviter = await acceptInvite(params.code ?? '');
    announce(i18n.t('friends.done.inviteAccepted', { name: inviter.displayName }));
  } catch (error) {
    const problem = error instanceof FriendsFailure ? error.problem : 'unexpected';
    return { problem };
  }
  throw redirect(paths.friends);
}
