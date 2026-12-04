import { type Page, seoSchema, walk } from '@ssb/schema';

import type { Schemas } from '../api/client';

/**
 * The Management tab's part of the mock API (A17): forms and their messages, publications,
 * the domain, visits, the team, API keys, webhooks and feature modules. Development only; the
 * data is made up but behaves like the real services of Student B will (B7, B9, B11, B13).
 */

type Submission = Schemas['Submission'];
type Publication = Omit<Schemas['Publication'], 'current'>;
type CustomDomain = Schemas['CustomDomain'];
type TeamMember = Omit<Schemas['TeamMember'], 'you'>;
type Invitation = Schemas['Invitation'];
type ApiKey = Schemas['ApiKey'];
type Webhook = Schemas['Webhook'];

export interface ManageData {
  submissions: Submission[];
  /** Forms that already got their sample messages. */
  seededForms: string[];
  publications: Publication[];
  currentPublication: string | null;
  domain: CustomDomain | null;
  domainChecks: number;
  members: TeamMember[];
  invitations: Invitation[];
  apiKeys: ApiKey[];
  webhooks: Webhook[];
  modules: Record<string, boolean>;
}

/** The parts of a stored project this module needs. */
export interface ManagedProject {
  id: string;
  ownerId: string;
  url: string | null;
  publishedAt: string | null;
  updatedAt: string;
  pages: { page: Page; version: number }[];
  forms?: { recipient: string | null };
  manage?: ManageData;
}

export const moduleCatalog = [
  {
    id: 'events',
    name: 'Събития',
    description: 'Календар със събития, които посетителите могат да добавят в своя календар.',
  },
  { id: 'gallery', name: 'Галерия', description: 'Албуми със снимки с описания.' },
  {
    id: 'newsletter',
    name: 'Бюлетин',
    description: 'Посетителите се записват да получават новини по имейл.',
  },
] as const;

const id = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;

export function emptyManageData(): ManageData {
  return {
    submissions: [],
    seededForms: [],
    publications: [],
    currentPublication: null,
    domain: null,
    domainChecks: 0,
    members: [],
    invitations: [],
    apiKeys: [],
    webhooks: [],
    modules: {},
  };
}

/** A number from a text that stays the same for the same text (for made-up visits). */
function seeded(text: string): () => number {
  let state = 7;
  for (const char of text) state = (state * 31 + (char.codePointAt(0) ?? 0)) % 2147483647;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}

const sampleMessages = [
  {
    name: 'Мария Петрова',
    email: 'maria@primer.bg',
    message: 'Здравейте! Може ли да запазя час за събота сутрин?',
  },
  { name: 'Иван Георгиев', email: 'ivan@primer.bg', message: 'Работите ли и в неделя?' },
  {
    name: 'Елена Димитрова',
    email: 'elena@primer.bg',
    message: 'Благодаря за бързия отговор миналата седмица!',
  },
];

export interface UserInfo {
  name: string;
  email: string;
}

/** The Management methods of the mock database. */
export function manageMethods(
  ownProject: (userId: string, projectId: string) => ManagedProject | undefined,
  userOf: (userId: string) => UserInfo | undefined,
  save: () => void,
) {
  const managed = (userId: string, projectId: string) => {
    const project = ownProject(userId, projectId);
    if (!project) return undefined;
    project.manage ??= emptyManageData();
    return { project, data: project.manage };
  };

  const formsOf = (project: ManagedProject) => {
    const forms: { id: string; pageId: string; pageTitle: string }[] = [];
    for (const { page } of project.pages) {
      walk(page.root, (block) => {
        if (block.type === 'contact-form')
          forms.push({ id: block.id, pageId: page.id, pageTitle: page.title });
      });
    }
    return forms;
  };

  const team = (project: ManagedProject, data: ManageData, userId: string) => {
    const owner = userOf(project.ownerId);
    const members = [
      {
        id: project.ownerId,
        name: owner?.name ?? '',
        email: owner?.email ?? '',
        role: 'owner' as const,
      },
      ...data.members,
    ];
    return {
      members: members.map((member) => ({ ...member, you: member.id === userId })),
      invitations: data.invitations,
    };
  };

  const domainState = (projectId: string, data: ManageData) => ({
    address: `https://${projectId}.sites.example`,
    custom: data.domain,
  });

  const modulesOf = (data: ManageData) => ({
    items: moduleCatalog.map((module) => ({
      ...module,
      enabled: data.modules[module.id] ?? false,
    })),
  });

  return {
    listForms(userId: string, projectId: string) {
      const found = managed(userId, projectId);
      if (!found) return undefined;
      const { project, data } = found;
      const forms = formsOf(project);
      // Each new form gets a few made-up messages, so the table has something to show.
      for (const form of forms) {
        if (data.seededForms.includes(form.id)) continue;
        data.seededForms.push(form.id);
        sampleMessages.forEach((sample, index) => {
          data.submissions.push({
            id: id('msg'),
            formId: form.id,
            receivedAt: new Date(Date.now() - (index + 1) * 26 * 3600_000).toISOString(),
            ...sample,
          });
        });
        save();
      }
      return {
        recipient: project.forms?.recipient ?? null,
        items: forms.map((form) => ({
          ...form,
          submissions: data.submissions.filter((item) => item.formId === form.id).length,
        })),
      };
    },

    listSubmissions(userId: string, projectId: string, formId: string) {
      const found = managed(userId, projectId);
      if (!found || !formsOf(found.project).some((form) => form.id === formId)) return undefined;
      return {
        items: found.data.submissions
          .filter((item) => item.formId === formId)
          .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)),
      };
    },

    /** Called by publish(): the new publication is the one online. */
    recordPublication(
      userId: string,
      projectId: string,
      result: { publishedAt: string; url: string },
    ) {
      const found = managed(userId, projectId);
      if (!found) return;
      const publication = { id: id('pub'), ...result };
      found.data.publications.unshift(publication);
      found.data.currentPublication = publication.id;
      save();
    },

    listPublications(userId: string, projectId: string) {
      const found = managed(userId, projectId);
      if (!found) return undefined;
      return {
        items: found.data.publications.map((item) => ({
          ...item,
          current: item.id === found.data.currentPublication,
        })),
      };
    },

    restorePublication(userId: string, projectId: string, publicationId: string) {
      const found = managed(userId, projectId);
      const publication = found?.data.publications.find((item) => item.id === publicationId);
      if (!found || !publication) return undefined;
      found.data.currentPublication = publication.id;
      found.project.publishedAt = new Date().toISOString();
      save();
      return { publishedAt: found.project.publishedAt, url: publication.url };
    },

    /** Takes the site offline: no publication is current, the project has no address online. */
    unpublish(userId: string, projectId: string): 'done' | 'not_published' | undefined {
      const found = managed(userId, projectId);
      if (!found) return undefined;
      if (!found.data.currentPublication || !found.project.publishedAt) return 'not_published';
      found.data.currentPublication = null;
      found.project.publishedAt = null;
      found.project.url = null;
      save();
      return 'done';
    },

    savePageSeo(
      userId: string,
      projectId: string,
      pageId: string,
      baseVersion: number,
      seo: unknown,
    ) {
      const project = ownProject(userId, projectId);
      const stored = project?.pages.find((item) => item.page.id === pageId);
      if (!project || !stored) return { ok: false as const, reason: 'not_found' as const };
      if (stored.version !== baseVersion) {
        return {
          ok: false as const,
          reason: 'version_conflict' as const,
          currentVersion: stored.version,
        };
      }
      const parsed = seoSchema.safeParse(seo);
      if (!parsed.success) return { ok: false as const, reason: 'invalid' as const };
      // The page itself does not change through this call, only its search texts.
      stored.page = { ...stored.page, seo: parsed.data };
      stored.version += 1;
      project.updatedAt = new Date().toISOString();
      save();
      return { ok: true as const, version: stored.version };
    },

    getDomain(userId: string, projectId: string) {
      const found = managed(userId, projectId);
      return found && domainState(projectId, found.data);
    },

    setDomain(userId: string, projectId: string, name: string) {
      const found = managed(userId, projectId);
      if (!found) return undefined;
      const host = name
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//, '')
        .replace(/\/.*$/, '');
      found.data.domain = {
        name: host,
        status: 'pending',
        records: [
          { type: 'A', name: '@', value: '203.0.113.10' },
          { type: 'CNAME', name: 'www', value: `${projectId}.sites.example` },
          { type: 'TXT', name: '_ssb', value: `ssb-verify=${projectId}` },
        ],
      };
      found.data.domainChecks = 0;
      save();
      return domainState(projectId, found.data);
    },

    /** The first check finds the records still missing; the next one finds them. */
    checkDomain(userId: string, projectId: string) {
      const found = managed(userId, projectId);
      if (!found) return undefined;
      if (found.data.domain) {
        found.data.domainChecks += 1;
        if (found.data.domainChecks >= 2) found.data.domain.status = 'active';
        save();
      }
      return domainState(projectId, found.data);
    },

    removeDomain(userId: string, projectId: string) {
      const found = managed(userId, projectId);
      if (!found) return undefined;
      found.data.domain = null;
      save();
      return domainState(projectId, found.data);
    },

    getAnalytics(userId: string, projectId: string, days: number) {
      const found = managed(userId, projectId);
      if (!found) return undefined;
      if (!found.project.publishedAt) return { total: 0, days: [], pages: [] };
      const random = seeded(projectId);
      const today = new Date();
      const list = Array.from({ length: days }, (_, index) => {
        const date = new Date(today);
        date.setDate(today.getDate() - (days - 1 - index));
        const weekend = date.getDay() === 0 || date.getDay() === 6;
        return {
          date: date.toISOString().slice(0, 10),
          visits: Math.round((weekend ? 18 : 35) + random() * 30 + index * 0.6),
        };
      });
      const total = list.reduce((sum, day) => sum + day.visits, 0);
      const home = Math.round(total * 0.58);
      const contact = Math.round(total * 0.24);
      // The parts add up to the total, as a reader of the table would expect.
      const pages = [
        { path: '/', visits: home },
        { path: '/#kontakti', visits: contact },
        { path: '/#za-nas', visits: total - home - contact },
      ];
      return { total, days: list, pages };
    },

    getTeam(userId: string, projectId: string) {
      const found = managed(userId, projectId);
      return found && team(found.project, found.data, userId);
    },

    invite(userId: string, projectId: string, email: string, role: 'editor' | 'viewer') {
      const found = managed(userId, projectId);
      if (!found) return undefined;
      found.data.invitations.push({ id: id('inv'), email: email.trim(), role });
      save();
      return team(found.project, found.data, userId);
    },

    cancelInvitation(userId: string, projectId: string, invitationId: string) {
      const found = managed(userId, projectId);
      if (!found || !found.data.invitations.some((item) => item.id === invitationId))
        return undefined;
      found.data.invitations = found.data.invitations.filter((item) => item.id !== invitationId);
      save();
      return team(found.project, found.data, userId);
    },

    changeRole(userId: string, projectId: string, memberId: string, role: 'editor' | 'viewer') {
      const found = managed(userId, projectId);
      const member = found?.data.members.find((item) => item.id === memberId);
      if (!found || !member) return undefined;
      member.role = role;
      save();
      return team(found.project, found.data, userId);
    },

    removeMember(userId: string, projectId: string, memberId: string) {
      const found = managed(userId, projectId);
      if (!found || !found.data.members.some((item) => item.id === memberId)) return undefined;
      found.data.members = found.data.members.filter((item) => item.id !== memberId);
      save();
      return team(found.project, found.data, userId);
    },

    /** Adds a made-up member (the demo projects start with one). */
    addMember(userId: string, projectId: string, member: TeamMember) {
      const found = managed(userId, projectId);
      if (!found) return;
      found.data.members.push(member);
      save();
    },

    listApiKeys(userId: string, projectId: string) {
      const found = managed(userId, projectId);
      return found && { items: found.data.apiKeys };
    },

    createApiKey(userId: string, projectId: string, name: string) {
      const found = managed(userId, projectId);
      if (!found) return undefined;
      const key = `ssb_${crypto.randomUUID().replaceAll('-', '')}`;
      found.data.apiKeys.push({
        id: id('key'),
        name: name.trim(),
        createdAt: new Date().toISOString(),
        lastUsedAt: null,
        preview: `…${key.slice(-4)}`,
      });
      save();
      return { key, items: found.data.apiKeys };
    },

    deleteApiKey(userId: string, projectId: string, keyId: string) {
      const found = managed(userId, projectId);
      if (!found || !found.data.apiKeys.some((item) => item.id === keyId)) return undefined;
      found.data.apiKeys = found.data.apiKeys.filter((item) => item.id !== keyId);
      save();
      return { items: found.data.apiKeys };
    },

    listWebhooks(userId: string, projectId: string) {
      const found = managed(userId, projectId);
      return found && { items: found.data.webhooks };
    },

    createWebhook(userId: string, projectId: string, url: string, events: Webhook['events']) {
      const found = managed(userId, projectId);
      if (!found) return undefined;
      found.data.webhooks.push({
        id: id('hook'),
        url: url.trim(),
        events,
        createdAt: new Date().toISOString(),
      });
      save();
      return { items: found.data.webhooks };
    },

    deleteWebhook(userId: string, projectId: string, webhookId: string) {
      const found = managed(userId, projectId);
      if (!found || !found.data.webhooks.some((item) => item.id === webhookId)) return undefined;
      found.data.webhooks = found.data.webhooks.filter((item) => item.id !== webhookId);
      save();
      return { items: found.data.webhooks };
    },

    listModules(userId: string, projectId: string) {
      const found = managed(userId, projectId);
      return found && modulesOf(found.data);
    },

    setModule(userId: string, projectId: string, moduleId: string, enabled: boolean) {
      const found = managed(userId, projectId);
      if (!found || !moduleCatalog.some((module) => module.id === moduleId)) return undefined;
      found.data.modules[moduleId] = enabled;
      save();
      return modulesOf(found.data);
    },
  };
}

export type ManageDb = ReturnType<typeof manageMethods>;
