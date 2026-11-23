import { randomUUID } from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import fastifyMultipart from '@fastify/multipart';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';

import { requireUser } from '../auth/routes.js';
import type { Database } from '../db/client.js';
import { projects, shopOrders, shopProducts, shops } from '../db/schema.js';
import { HttpError, notFound } from '../errors.js';
import type { FileStorage } from '../media/storage.js';
import { requireRole } from '../projects/members.js';
import { applyStripeEvent, euCountries } from './checkout.js';
import type { Commerce } from './settings.js';

interface Options {
  db: Database;
  storage: FileStorage;
  commerce: Commerce | null;
  studioUrl: string;
}

const configuration = z.object({
  country: z.enum(euCountries),
  currency: z.enum(['eur', 'dkk', 'sek', 'pln', 'czk', 'huf', 'ron']),
  shipping: z.partialRecord(z.enum(euCountries), z.number().int().min(0).max(1_000_000)),
  terms: z.string().trim().max(8_000),
  enabled: z.boolean(),
});
const productInput = z.object({
  name: z.string().trim().min(1).max(160),
  description: z.string().trim().max(3_000),
  collection: z.string().trim().max(80).default(''),
  variant: z.string().trim().max(80).default(''),
  taxCode: z.string().regex(/^txcd_[0-9]{8}$/),
  image: z
    .string()
    .max(2_048)
    .refine((value) => !value || /^(\/media\/[a-f0-9.-]+|https:\/\/[^\s]+)$/i.test(value)),
  price: z.number().int().min(1).max(1_000_000),
  stock: z.number().int().min(0).max(1_000_000).nullable(),
  active: z.boolean(),
});

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success)
    throw new HttpError(400, 'validation_failed', 'Check the submitted shop fields');
  return result.data;
}

const orderParams = z.object({ projectId: z.uuid(), orderId: z.uuid() });
const productParams = z.object({ projectId: z.uuid(), productId: z.uuid() });
const adminOrder = (order: typeof shopOrders.$inferSelect) => ({
  id: order.id,
  total: order.total,
  currency: order.currency,
  status: order.status,
  email: order.email,
  refunded: order.refunded,
  address: order.address,
  tracking: order.tracking,
  carrier: order.carrier,
  withdrawalAt: order.withdrawalAt,
  withdrawalNote: order.withdrawalNote,
  createdAt: order.createdAt,
  lines: order.lines.map((line) => ({
    name: line.name,
    quantity: line.quantity,
    unitAmount: line.unitAmount,
    fileName: line.fileName,
  })),
});
const unavailable = () =>
  new HttpError(503, 'commerce_unavailable', 'Stripe Connect is not configured');

export const commerceAdminRoutes: FastifyPluginAsync<Options> = async (
  app,
  { db, storage, commerce, studioUrl },
) => {
  await app.register(fastifyMultipart, {
    limits: { files: 1, parts: 1, fileSize: 32 * 1024 * 1024 },
  });
  const prefix = '/projects/:projectId/shop';
  app.addHook('onRequest', async (request) => {
    const { projectId } = parse(z.object({ projectId: z.uuid() }), request.params);
    const user = await requireUser(db, request);
    await requireRole(db, user.id, projectId, 'owner');
  });
  const readShop = async (projectId: string) => {
    const [shop] = await db.select().from(shops).where(eq(shops.projectId, projectId));
    if (!shop) throw notFound('Shop');
    return shop;
  };
  const checkoutReady = async (accountId: string) => {
    if (!commerce) throw unavailable();
    const account = await commerce.stripe.accounts.retrieve(accountId);
    if (!account.charges_enabled || !account.payouts_enabled) return false;
    const tax = await commerce.stripe.tax.settings.retrieve({}, { stripeAccount: accountId });
    return tax.status === 'active';
  };

  app.get<{ Params: { projectId: string } }>(prefix, async ({ params: { projectId } }) => {
    const [shop] = await db.select().from(shops).where(eq(shops.projectId, projectId));
    const [project] = await db
      .select({ key: projects.siteKey, url: projects.url })
      .from(projects)
      .where(eq(projects.id, projectId));
    const products = await db
      .select()
      .from(shopProducts)
      .where(eq(shopProducts.projectId, projectId))
      .orderBy(shopProducts.name);
    const orders = await db
      .select()
      .from(shopOrders)
      .where(eq(shopOrders.projectId, projectId))
      .orderBy(desc(shopOrders.createdAt))
      .limit(100);
    return {
      configured: Boolean(commerce),
      shop,
      storefront:
        commerce && project?.key && project.url && shop?.enabled
          ? `${commerce.runtimeUrl}/shops/${project.key}`
          : null,
      products: products.map(({ fileKey, ...product }) => ({
        ...product,
        digital: Boolean(fileKey),
      })),
      orders: orders.map(adminOrder),
    };
  });

  app.put<{ Params: { projectId: string } }>(prefix, async (request) => {
    const { projectId } = request.params;
    const input = parse(configuration, request.body);
    const [current] = await db.select().from(shops).where(eq(shops.projectId, projectId));
    if (current?.accountId && current.country !== input.country) {
      throw new HttpError(
        409,
        'country_locked',
        'The connected account determines the merchant country',
      );
    }
    if (current && current.currency !== input.currency) {
      const [product] = await db
        .select({ id: shopProducts.id })
        .from(shopProducts)
        .where(eq(shopProducts.projectId, projectId))
        .limit(1);
      if (product)
        throw new HttpError(
          409,
          'currency_locked',
          'The catalogue already has prices in the current currency',
        );
    }
    if (
      input.enabled &&
      (!current?.accountId || !input.terms || !(await checkoutReady(current.accountId)))
    ) {
      throw new HttpError(
        409,
        'shop_unready',
        'Complete Stripe onboarding and enter the shop terms first',
      );
    }
    await db
      .insert(shops)
      .values({ projectId, ...input })
      .onConflictDoUpdate({
        target: shops.projectId,
        set: input,
      });
    return { ok: true };
  });

  app.post<{ Params: { projectId: string } }>(
    `${prefix}/connect`,
    async ({ params: { projectId } }) => {
      if (!commerce) throw unavailable();
      const shop = await readShop(projectId);
      let accountId = shop.accountId;
      if (!accountId) {
        const account = await commerce.stripe.accounts.create(
          { type: 'standard', country: shop.country },
          { idempotencyKey: `sketchy-connect-${projectId}` },
        );
        accountId = account.id;
        await db.update(shops).set({ accountId }).where(eq(shops.projectId, projectId));
      }
      const back = new URL(`/p/${projectId}/manage/shop`, studioUrl).href;
      const accountLink = await commerce.stripe.accountLinks.create({
        account: accountId,
        type: 'account_onboarding',
        return_url: back,
        refresh_url: back,
      });
      return { url: accountLink.url };
    },
  );

  app.post<{ Params: { projectId: string } }>(`${prefix}/products`, async (request, reply) => {
    const { projectId } = request.params;
    await readShop(projectId);
    const [product] = await db
      .insert(shopProducts)
      .values({
        projectId,
        ...parse(productInput, request.body),
      })
      .returning({ id: shopProducts.id });
    return reply.code(201).send(product);
  });

  app.put(`${prefix}/products/:productId`, async (request) => {
    const { projectId, productId } = parse(productParams, request.params);
    const changed = await db
      .update(shopProducts)
      .set(parse(productInput, request.body))
      .where(and(eq(shopProducts.projectId, projectId), eq(shopProducts.id, productId)))
      .returning();
    if (!changed.length) throw notFound('Product');
    return { ok: true };
  });

  app.post(`${prefix}/products/:productId/file`, async (request) => {
    const { projectId, productId } = parse(productParams, request.params);
    const guard = and(eq(shopProducts.projectId, projectId), eq(shopProducts.id, productId));
    const [product] = await db.select({ id: shopProducts.id }).from(shopProducts).where(guard);
    if (!product) throw notFound('Product');
    const file = request.isMultipart() ? await request.file() : undefined;
    if (!file || file.fieldname !== 'file')
      throw new HttpError(400, 'file_required', 'Choose a file');
    const bytes = await file.toBuffer();
    const fileKey = `shop-private/${projectId}/${randomUUID()}`;
    await storage.put(fileKey, bytes, 'application/octet-stream');
    const fileName = file.filename.replace(/[\p{Cc}/\\]/gu, '_').slice(0, 160) || 'download';
    await db.update(shopProducts).set({ fileKey, fileName, stock: null }).where(guard);
    return { ok: true };
  });

  app.post(`${prefix}/orders/:orderId/ship`, async (request) => {
    const { orderId, projectId } = parse(orderParams, request.params);
    const shipping = parse(
      z.object({
        carrier: z.string().trim().min(1).max(80),
        tracking: z.string().trim().min(1).max(120),
      }),
      request.body,
    );
    const updated = await db
      .update(shopOrders)
      .set({ ...shipping, shippedAt: new Date() })
      .where(
        and(
          eq(shopOrders.projectId, projectId),
          eq(shopOrders.id, orderId),
          eq(shopOrders.status, 'paid'),
        ),
      )
      .returning();
    if (!updated.length) throw notFound('Paid order');
    return { ok: true };
  });

  app.post(`${prefix}/orders/:orderId/refund`, async (request, reply) => {
    if (!commerce) throw unavailable();
    const { orderId, projectId } = parse(orderParams, request.params);
    const { amount, key } = parse(
      z.object({ amount: z.number().int().positive().optional(), key: z.uuid() }),
      request.body,
    );
    const [order] = await db
      .select()
      .from(shopOrders)
      .where(and(eq(shopOrders.id, orderId), eq(shopOrders.projectId, projectId)));
    if (!order?.paymentId || order.status !== 'paid') throw notFound('Paid order');
    if (amount && amount > order.total - order.refunded)
      throw new HttpError(400, 'refund_amount', 'The amount exceeds the remaining payment');
    await commerce.stripe.refunds.create(
      {
        payment_intent: order.paymentId,
        ...(amount ? { amount } : {}),
      },
      { stripeAccount: order.accountId, idempotencyKey: `sketchy-refund-${order.id}-${key}` },
    );
    return reply.code(202).send({ ok: true });
  });
};

export const commerceWebhookRoutes: FastifyPluginAsync<{
  db: Database;
  commerce: Commerce;
}> = async (app, { db, commerce }) => {
  app.removeContentTypeParser('application/json');
  app.addContentTypeParser('application/json', { parseAs: 'buffer' }, (_request, body, done) =>
    done(null, body),
  );
  app.post('/stripe/connect/webhook', async (request, reply) => {
    const signature = request.headers['stripe-signature'];
    if (typeof signature !== 'string' || !Buffer.isBuffer(request.body))
      return reply.code(400).send();
    let event;
    try {
      event = commerce.stripe.webhooks.constructEvent(
        request.body,
        signature,
        commerce.webhookSecret,
      );
    } catch {
      return reply.code(400).send({ code: 'invalid_signature' });
    }
    await applyStripeEvent(db, event);
    return reply.code(204).send();
  });
};
