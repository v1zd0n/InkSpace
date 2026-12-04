import type { DesignTokens, Operation, Page, Seo, Site, SiteSettings } from '@ssb/schema';
import { type PostBody, postStatuses } from '@ssb/content';
import { sql } from 'drizzle-orm';
import type { SiteCheckReport } from '../publishing/siteCheck.js';
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

/**
 * The database tables. After changing this file run `pnpm --filter @ssb/api db:generate`
 * to write a migration into drizzle/, and commit both.
 */

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Always stored trimmed and in lower case, so one address cannot register twice. */
    email: text('email').notNull(),
    name: text('name').notNull(),
    /** argon2id hash (PHC string); the password itself is never stored. */
    passwordHash: text('password_hash').notNull(),
    createdAt: createdAt(),
  },
  (table) => [uniqueIndex('users_email_unique').on(table.email)],
);

export const sessions = pgTable(
  'sessions',
  {
    /** SHA-256 of the token in the cookie: a leaked database does not give working cookies. */
    tokenHash: text('token_hash').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [index('sessions_user_id_index').on(table.userId)],
);

export const projects = pgTable('projects', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  settings: jsonb('settings').$type<SiteSettings>().notNull(),
  tokens: jsonb('tokens').$type<DesignTokens>().notNull(),
  /** Grows with every saved batch of site operations (design tokens). */
  siteVersion: integer('site_version').notNull().default(0),
  homePageId: text('home_page_id').notNull(),
  createdAt: createdAt(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  url: text('url'),
  /** The site's own subdomain (`pekarna` → pekarna.<domain>), chosen at the first publish. */
  siteName: text('site_name').unique('projects_site_name_unique'),
  /** The publication that is online now. */
  publicationId: uuid('publication_id'),
  /**
   * The public key of the published site for the runtime (`site_…`), made at the first publish.
   * It is in the site's pages, so it is not a secret, but nobody can guess it.
   */
  siteKey: text('site_key').unique('projects_site_key_unique'),
  /** Where the messages of the site's contact forms go; null: to the owner's account. */
  formRecipient: text('form_recipient'),
  /** The site's own icon, a picture of the project (`/media/<icon>`); null: one made from its name. */
  icon: text('icon'),
  /** A template ("Моите шаблони"): a frozen copy of a site to start new ones from, not a site. */
  isTemplate: boolean('is_template').notNull().default(false),
});

/** When a site's changes go to its GitHub repository by themselves. */
export const gitHubPushModes = ['auto', 'publish', 'manual'] as const;
export type GitHubPushMode = (typeof gitHubPushModes)[number];

/**
 * The GitHub repository a site's changes go to. No token is kept: each push brings the person's
 * own.
 */
export const githubRepositories = pgTable('github_repositories', {
  projectId: uuid('project_id')
    .primaryKey()
    .references(() => projects.id, { onDelete: 'cascade' }),
  /** `owner/name`. */
  fullName: text('full_name').notNull(),
  url: text('url').notNull(),
  branch: text('branch').notNull(),
  private: boolean('private').notNull(),
  pagesUrl: text('pages_url'),
  /** GitHub's key of the licence (`mit`), for the README. */
  licence: text('licence').notNull(),
  /** `auto`: when work stops for a moment; `publish`: with each publication; `manual`: the button. */
  push: text('push').$type<GitHubPushMode>().notNull().default('auto'),
  lastCommit: text('last_commit').notNull(),
  pushedAt: timestamp('pushed_at', { withTimezone: true }).notNull(),
  createdAt: createdAt(),
});

export interface ShopLine {
  productId: string;
  name: string;
  quantity: number;
  unitAmount: number;
  taxCode?: string;
  fileKey: string | null;
  fileName: string | null;
}

export const shops = pgTable('shops', {
  projectId: uuid('project_id')
    .primaryKey()
    .references(() => projects.id, { onDelete: 'cascade' }),
  accountId: text('account_id'),
  country: text('country').notNull(),
  currency: text('currency').notNull(),
  shipping: jsonb('shipping').$type<Record<string, number>>().notNull(),
  terms: text('terms').notNull().default(''),
  enabled: boolean('enabled').notNull().default(false),
});

export const shopProducts = pgTable(
  'shop_products',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => shops.projectId, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    collection: text('collection').notNull().default(''),
    variant: text('variant').notNull().default(''),
    taxCode: text('tax_code').notNull().default('txcd_99999999'),
    image: text('image').notNull().default(''),
    price: integer('price').notNull(),
    stock: integer('stock'),
    fileKey: text('file_key'),
    fileName: text('file_name'),
    active: boolean('active').notNull().default(true),
  },
  (table) => [
    index('shop_products_project_idx').on(table.projectId, table.id),
    check('shop_products_price_positive', sql`${table.price} > 0`),
    check('shop_products_stock_valid', sql`${table.stock} >= 0`),
  ],
);

export const shopOrders = pgTable(
  'shop_orders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id),
    accountId: text('account_id').notNull(),
    checkoutKey: uuid('checkout_key').notNull(),
    accessHash: text('access_hash').notNull(),
    sessionId: text('session_id').unique(),
    paymentId: text('payment_id').unique(),
    currency: text('currency').notNull(),
    shippingCountry: text('shipping_country'),
    shippingAmount: integer('shipping_amount').notNull(),
    total: integer('total').notNull(),
    tax: integer('tax').notNull().default(0),
    refunded: integer('refunded').notNull().default(0),
    status: text('status')
      .$type<'pending' | 'paid' | 'expired' | 'refunded' | 'disputed'>()
      .notNull(),
    lines: jsonb('lines').$type<ShopLine[]>().notNull(),
    address: jsonb('address').$type<Record<string, unknown>>(),
    email: text('email'),
    shippedAt: timestamp('shipped_at', { withTimezone: true }),
    carrier: text('carrier'),
    tracking: text('tracking'),
    digitalTerms: text('digital_terms'),
    receiptSentAt: timestamp('receipt_sent_at', { withTimezone: true }),
    receiptAttemptAt: timestamp('receipt_attempt_at', { withTimezone: true }),
    withdrawalAt: timestamp('withdrawal_at', { withTimezone: true }),
    withdrawalNote: text('withdrawal_note'),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex('shop_orders_checkout_idx').on(table.projectId, table.checkoutKey),
    index('shop_orders_project_created_idx').on(table.projectId, table.createdAt),
    index('shop_orders_receipt_idx')
      .on(table.createdAt)
      .where(sql`${table.receiptSentAt} is null and ${table.status} = 'paid'`),
  ],
);

export const shopEvents = pgTable('shop_events', {
  id: text('id').primaryKey(),
  createdAt: createdAt(),
});

export const roles = ['owner', 'editor', 'viewer'] as const;
export type Role = (typeof roles)[number];
export const roleEnum = pgEnum('project_role', roles);

/** Who may open a project, and what they may do there. */
export const projectMembers = pgTable(
  'project_members',
  {
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: roleEnum('role').notNull(),
    createdAt: createdAt(),
    /** "Любим": the member's own mark, first in their list of projects. */
    favourite: boolean('favourite').notNull().default(false),
    /** Put away by this member: shown only under "Архив"; nothing is deleted. */
    archivedAt: timestamp('archived_at', { withTimezone: true }),
  },
  (table) => [
    primaryKey({ columns: [table.projectId, table.userId] }),
    index('project_members_user_id_index').on(table.userId),
  ],
);

/** Private reusable sections, media descriptions and durable site checkpoints. */
export const workspaceEntries = pgTable(
  'workspace_entries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    name: text('name').notNull(),
    data: jsonb('data').$type<unknown>().notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    index('workspace_project_kind_index').on(table.projectId, table.kind, table.createdAt),
    index('workspace_user_kind_index').on(table.userId, table.kind),
  ],
);

export const pages = pgTable(
  'pages',
  {
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    /** The page id from @ssb/schema; unique inside its project. */
    id: text('id').notNull(),
    /** Order of the page in the site's page list. */
    position: integer('position').notNull().default(0),
    /** The current page (a `Page` from @ssb/schema). */
    document: jsonb('document').$type<Page>().notNull(),
    /** Grows with every saved batch of operations. */
    version: integer('version').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.projectId, table.id] })],
);

export const versionKinds = ['create', 'edit', 'restore'] as const;
export type VersionKind = (typeof versionKinds)[number];
export const versionKindEnum = pgEnum('page_version_kind', versionKinds);

/**
 * One row per saved batch: the operations and their inverses. Applying the inverses of the
 * newer rows, newest first, gives back the page of an older version.
 */
/** A change of a page's `seo` object (see `pageVersions.seo`). */
export interface SeoChange {
  before: Seo;
  after: Seo;
}

export const pageVersions = pgTable(
  'page_versions',
  {
    projectId: uuid('project_id').notNull(),
    pageId: text('page_id').notNull(),
    version: integer('version').notNull(),
    kind: versionKindEnum('kind').notNull(),
    operations: jsonb('operations').$type<Operation[]>().notNull(),
    /** Undo of `operations`, already in the order to apply them. */
    inverses: jsonb('inverses').$type<Operation[]>().notNull(),
    /** For a restore: the version that was brought back. */
    restoredFrom: integer('restored_from'),
    /**
     * The page's search and sharing texts before and after, when this version changed them; there
     * is no operation for them, so restoring an older version reads them from here.
     */
    seo: jsonb('seo').$type<SeoChange>(),
    authorId: uuid('author_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.projectId, table.pageId, table.version] }),
    foreignKey({
      columns: [table.projectId, table.pageId],
      foreignColumns: [pages.projectId, pages.id],
    }).onDelete('cascade'),
  ],
);

/** An uploaded picture. Its files are in the file storage under `fileName` and the variants. */
export const media = pgTable(
  'media',
  {
    id: uuid('id').primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    /** `<id>.<ext>`, also its address: /media/<fileName>. */
    fileName: text('file_name').notNull(),
    contentType: text('content_type').notNull(),
    /** Bytes of the stored original. */
    size: integer('size').notNull(),
    width: integer('width').notNull(),
    height: integer('height').notNull(),
    /** The smaller WebP versions: address and size of each. */
    variants: jsonb('variants').$type<{ url: string; width: number; height: number }[]>().notNull(),
    uploadedBy: uuid('uploaded_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (table) => [index('media_project_id_index').on(table.projectId)],
);

/**
 * One row per publish: the whole site as it went online (pages, design tokens, settings), so an
 * earlier publication can be built and put online again exactly as it was.
 */
export const publications = pgTable(
  'publications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    site: jsonb('site').$type<Site>().notNull(),
    url: text('url').notNull(),
    publishedBy: uuid('published_by').references(() => users.id, { onDelete: 'set null' }),
    publishedAt: timestamp('published_at', { withTimezone: true }).notNull().defaultNow(),
    /** The last "Проверка на публикувания сайт" of this publication; null: not checked yet. */
    check: jsonb('check').$type<SiteCheckReport>(),
  },
  (table) => [index('publications_project_id_index').on(table.projectId)],
);

export const postStatusEnum = pgEnum('post_status', postStatuses);

/** The blog's posts (B19): drafts, scheduled posts and published ones. */
export const posts = pgTable(
  'posts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    /** The post's address on the site, after /blog/; unique inside its project. */
    slug: text('slug').notNull(),
    status: postStatusEnum('status').notNull().default('draft'),
    categories: jsonb('categories').$type<string[]>().notNull().default([]),
    /** The text: a ProseMirror document (`PostBody` of @ssb/content). */
    body: jsonb('body').$type<PostBody>().notNull(),
    excerpt: text('excerpt').notNull(),
    /** For a scheduled post: when it goes online. */
    publishAt: timestamp('publish_at', { withTimezone: true }),
    /** For a published post: when it went online. */
    publishedAt: timestamp('published_at', { withTimezone: true }),
    /** Grows with every save, publish and unpublish. */
    version: integer('version').notNull().default(1),
    authorId: uuid('author_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('posts_project_slug_unique').on(table.projectId, table.slug),
    index('posts_scheduled_index').on(table.status, table.publishAt),
  ],
);

/**
 * People invited to a project by e-mail who have not joined yet. The e-mail carries a secret
 * link; whoever opens it signed in joins with the invitation's role (see team/team.ts).
 */
export const invitations = pgTable(
  'invitations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    /** Trimmed and in lower case, like `users.email`. */
    email: text('email').notNull(),
    role: roleEnum('role').notNull(),
    /** SHA-256 of the secret of the link; the secret itself is only in the e-mail. */
    tokenHash: text('token_hash').notNull(),
    invitedBy: uuid('invited_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex('invitations_project_email_unique').on(table.projectId, table.email),
    uniqueIndex('invitations_token_hash_unique').on(table.tokenHash),
  ],
);

/**
 * What the feature modules of published sites keep (services/runtime): a contact form's
 * messages, and later events, sign-ups, … Each row belongs to one site and one module.
 */
export const moduleRecords = pgTable(
  'module_records',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    moduleId: text('module_id').notNull(),
    /** e.g. `submissions`. */
    collection: text('collection').notNull(),
    data: jsonb('data').$type<Record<string, unknown>>().notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    index('module_records_list_index').on(
      table.projectId,
      table.moduleId,
      table.collection,
      table.createdAt,
    ),
  ],
);

/**
 * Keys for programs that read one site's data through the API (Management tab → Advanced).
 * Only the SHA-256 of a key is kept; the whole key is shown once, when it is made.
 */
export const apiKeys = pgTable(
  'api_keys',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    keyHash: text('key_hash').notNull(),
    /** The last characters of the key, so people can tell their keys apart. */
    preview: text('preview').notNull(),
    /** The key reads as this person (the owner who made it), within its own site only. */
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('api_keys_key_hash_unique').on(table.keyHash),
    index('api_keys_project_id_index').on(table.projectId),
  ],
);

/** The events a webhook can be told about. */
export const webhookEvents = ['published', 'form-submitted'] as const;
export type WebhookEvent = (typeof webhookEvents)[number];

/** Addresses (https only) that get a signed POST when something happens on a site. */
export const webhooks = pgTable(
  'webhooks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    url: text('url').notNull(),
    events: text('events').array().$type<WebhookEvent[]>().notNull(),
    /** Signs every delivery (HMAC-SHA256), so the receiver knows it came from us. */
    secret: text('secret').notNull(),
    createdAt: createdAt(),
  },
  (table) => [index('webhooks_project_id_index').on(table.projectId)],
);

export const domainStatuses = ['pending', 'active'] as const;
export type DomainStatus = (typeof domainStatuses)[number];

/**
 * A site's own domain (`pekarna.bg`). It is `pending` until its DNS records are found, with the
 * TXT record proving that whoever set the domain up owns it; only one site has a domain active.
 */
export const customDomains = pgTable(
  'custom_domains',
  {
    projectId: uuid('project_id')
      .primaryKey()
      .references(() => projects.id, { onDelete: 'cascade' }),
    /** Lower case, in ASCII (an IDN like `пекарна.бг` is kept as `xn--…`), without `www.`. */
    name: text('name').notNull(),
    /** The value of the TXT record that proves the domain is the site owner's. */
    token: text('token').notNull(),
    status: text('status').$type<DomainStatus>().notNull().default('pending'),
    createdAt: createdAt(),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('custom_domains_active_name_unique')
      .on(table.name)
      .where(sql`${table.status} = 'active'`),
    index('custom_domains_name_index').on(table.name),
  ],
);

/** Which feature modules (services/runtime) a site has turned on or off; no row: the default. */
export const siteModules = pgTable(
  'site_modules',
  {
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    moduleId: text('module_id').notNull(),
    enabled: boolean('enabled').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.projectId, table.moduleId] })],
);

/**
 * Reports about the studio from the accessibility statement's form (`POST /feedback`). Anyone
 * may send one; `userId` is who was logged in, if anyone. The email is only for an answer.
 */
export const feedback = pgTable(
  'feedback',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    kind: text('kind').$type<'accessibility'>().notNull(),
    message: text('message').notNull(),
    page: text('page'),
    assistiveTech: text('assistive_tech'),
    email: text('email'),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (table) => [index('feedback_created_at_index').on(table.createdAt)],
);
