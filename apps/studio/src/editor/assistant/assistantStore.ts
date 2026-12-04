import type { Chat } from '@ai-sdk/react';
import { create } from 'zustand';

import type { HistoryEntry } from '../editorStore';
import type { AssistantMessage, Proposal } from './proposal';
import type { SiteConcept, SiteProgress } from './siteParts';

export type Decision = 'accepted' | 'discarded' | 'undone';

interface AssistantState {
  /** The proposal shown in the preview, waiting for Accept or Discard. */
  shown: Proposal | null;
  /** What people did with each proposal or artwork preview, by its id. */
  decisions: Readonly<Record<string, Decision>>;
  /** The undo step that accepting each proposal made, so "Отмени" can take back just that. */
  steps: Readonly<Record<string, HistoryEntry>>;
  /** A request from elsewhere (a voice phrase that is no command) for the chat to send. */
  request: string | null;
  queuedRequests: string[];
  answerQuestionByVoice: ((text: string) => void) | null;
  localReady: boolean;
  /** Whether the chat is open (in place of the sections beside the site). */
  open: boolean;
  /** The conversation, kept here so it stays when the chat moves to the other side. */
  chat: Chat<AssistantMessage> | null;
  /**
   * The conversation is making a whole site: from "Разкажи на охлюва", or after the snail asked
   * its questions about a site, until it proposes the site. Each message then goes to the site.
   */
  siteMode: boolean;
  setSiteMode(on: boolean): void;
  /** Where the snail is while it makes a site (the status says it). */
  siteProgress: SiteProgress | null;
  setSiteProgress(progress: SiteProgress | null): void;
  /** What the snail thought of for the site it is making now (sketched while it writes). */
  siteConcept: SiteConcept | null;
  setSiteConcept(concept: SiteConcept | null): void;
  /** The site was begun on an empty page: the snail builds it without asking first. */
  buildsAtOnce: boolean;
  setBuildsAtOnce(on: boolean): void;
  ask(text: string | null): void;
  keepChat(chat: Chat<AssistantMessage>): void;
  setOpen(open: boolean): void;
  show(proposal: Proposal): void;
  decide(proposalId: string, decision: Decision, step?: HistoryEntry): void;
  reset(): void;
}

/** State of the assistant's proposals, shared by the chat panel and the preview. */
export const useAssistantStore = create<AssistantState>()((set) => ({
  shown: null,
  decisions: {},
  steps: {},
  request: null,
  queuedRequests: [],
  answerQuestionByVoice: null,
  localReady: false,
  open: false,
  chat: null,
  siteMode: false,
  setSiteMode: (siteMode) => set({ siteMode }),
  siteProgress: null,
  setSiteProgress: (siteProgress) => set({ siteProgress }),
  siteConcept: null,
  setSiteConcept: (siteConcept) => set({ siteConcept }),
  buildsAtOnce: false,
  setBuildsAtOnce: (buildsAtOnce) => set({ buildsAtOnce }),
  ask: (request) =>
    set((state) =>
      request === null
        ? {
            request: state.queuedRequests[0] ?? null,
            queuedRequests: state.queuedRequests.slice(1),
          }
        : state.request
          ? { queuedRequests: [...state.queuedRequests, request] }
          : { request },
    ),
  keepChat: (chat) => set({ chat }),
  setOpen: (open) => set({ open }),
  show: (proposal) => set({ shown: proposal }),
  decide: (proposalId, decision, step) =>
    set((state) => ({
      shown: state.shown?.id === proposalId ? null : state.shown,
      decisions: { ...state.decisions, [proposalId]: decision },
      steps: step ? { ...state.steps, [proposalId]: step } : state.steps,
    })),
  reset: () =>
    set({
      shown: null,
      decisions: {},
      steps: {},
      request: null,
      queuedRequests: [],
      answerQuestionByVoice: null,
      localReady: false,
      open: false,
      chat: null,
      siteMode: false,
      siteProgress: null,
      siteConcept: null,
      buildsAtOnce: false,
    }),
}));
