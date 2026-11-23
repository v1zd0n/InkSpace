import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import Fastify from 'fastify';
import Stripe from 'stripe';
import { describe, expect, it } from 'vitest';

import { projects, shopOrders, shopProducts, shops } from '../db/schema.js';
import { memoryStorage } from '../media/storage.js';
import { createProject, registerUser, useTestApp } from '../test/helpers.js';
import { applyStripeEvent, bookCheckout, type Shop } from './checkout.js';
import { registerStorefront } from './storefront.js';

const stripe = new Stripe('sk_test_fixture');
const commerce = {
  stripe,
  webhookSecret: 'whsec_fixture',
  accessSecret: 'fixture only has no production credentials',
  runtimeUrl: 'https://store.example.com',
};
const connectedAccount = 'acct_fixture';

describe('store orders and Stripe events', () => {
  const context = useTestApp({ commerce });

  async function store() {
    const owner = await registerUser(context.app);
    const project = await createProject(context.app, owner);
    const [shop] = await context.db
      .insert(shops)
      .values({
        projectId: project.id,
        enabled: true,
        accountId: connectedAccount,
        country: 'BG',
        currency: 'eur',
        shipping: { BG: 350 },
        terms: 'Delivery and digital terms',
      })
      .returning();
    const [physical, digital] = await context.db
      .insert(shopProducts)
      .values([
        { projectId: project.id, name: 'Ceramic bowl', price: 2100, stock: 1 },
        {
          projectId: project.id,
          name: 'Ceramics guide',
          price: 700,
          fileKey: 'private/guide',
          fileName: 'guide.pdf',
        },
      ])
      .returning();
    return { owner, shop: shop!, physical: physical!, digital: digital! };
  }
  const purchase = (id: string, key: string = randomUUID()) => ({
    key,
    items: [{ id, quantity: 1 }],
    country: 'BG' as const,
    acceptDigital: true,
  });

  const eventFor = (order: typeof shopOrders.$inferSelect, type: string, id = randomUUID()) =>
    ({
      id,
      type,
      account: connectedAccount,
      data: {
        object: {
          id: `cs_${order.id}`,
          metadata: { orderId: order.id },
          currency: order.currency,
          amount_total: order.total,
          amount_subtotal: order.total - order.shippingAmount,
          payment_status: 'paid',
          payment_intent: `pi_${order.id}`,
          customer_details: { email: 'buyer@example.com' },
        },
      },
    }) as unknown as Stripe.Event;

  it('serializes competing reservations and releases an expired reservation only once', async () => {
    const { shop, physical } = await store();
    const attempts = await Promise.allSettled([
      bookCheckout(context.db, shop, purchase(physical.id), 'buyerA'),
      bookCheckout(context.db, shop, purchase(physical.id), 'buyerB'),
    ]);
    const bookings = attempts.filter((attempt) => attempt.status === 'fulfilled');
    expect(bookings).toHaveLength(1);
    const order = bookings[0]!.value;
    const replay = await bookCheckout(
      context.db,
      shop,
      purchase(physical.id, order.checkoutKey),
      'buyerA',
    );
    expect(replay.id).toBe(order.id);
    const expired = eventFor(order, 'checkout.session.expired');
    await applyStripeEvent(context.db, expired);
    await applyStripeEvent(context.db, expired);
    const [product] = await context.db
      .select()
      .from(shopProducts)
      .where(eq(shopProducts.id, physical.id));
    expect(product?.stock).toBe(1);
  });

  it('scopes signed Stripe events to the connected account and confirms the stored amounts', async () => {
    const { shop, digital, physical, owner } = await store();
    const mixed = purchase(physical.id);
    mixed.items.push({ id: digital.id, quantity: 1 });
    await expect(
      bookCheckout(context.db, shop, { ...mixed, acceptDigital: false }, 'buyer'),
    ).rejects.toMatchObject({ code: 'digital_consent_required' });
    const order = await bookCheckout(context.db, shop, mixed, 'buyer');
    expect(order.total).toBe(3150);
    const inject = (event: Stripe.Event, signed = true) => {
      const payload = JSON.stringify({ ...event, object: 'event' });
      const signature = signed
        ? stripe.webhooks.generateTestHeaderString({ payload, secret: commerce.webhookSecret })
        : 'invalid';
      return context.app.inject({
        method: 'POST',
        url: '/api/stripe/connect/webhook',
        payload,
        headers: { 'content-type': 'application/json', 'stripe-signature': signature },
      });
    };
    const completed = eventFor(order, 'checkout.session.completed');
    expect((await inject(completed, false)).statusCode).toBe(400);
    expect(
      (await inject({ ...completed, id: randomUUID(), account: 'acct_other' })).statusCode,
    ).toBe(204);
    const [pending] = await context.db.select().from(shopOrders).where(eq(shopOrders.id, order.id));
    expect(pending?.status).toBe('pending');
    expect((await inject(completed)).statusCode).toBe(204);
    expect((await inject(completed)).statusCode).toBe(204);
    const response = await context.app.inject({
      method: 'GET',
      url: `/api/projects/${shop.projectId}/shop`,
      cookies: owner.cookies,
    });
    expect(response.json().orders).toMatchObject([{ status: 'paid', email: 'buyer@example.com' }]);
    expect(response.body).not.toContain('private/guide');
    const stranger = await registerUser(context.app);
    expect(
      (
        await context.app.inject({
          method: 'GET',
          url: `/api/projects/${shop.projectId}/shop`,
          cookies: stranger.cookies,
        })
      ).statusCode,
    ).toBe(404);
  });

  it('scopes product IDs to their own shop', async () => {
    const first = await store();
    const second = await store();
    await expect(
      bookCheckout(context.db, second.shop as Shop, purchase(first.digital.id), 'buyer'),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it('serves product pages publicly and delivers files only to the buyer of a paid order', async () => {
    const first = await store();
    const second = await store();
    const key = 'site_shop_test_fixture';
    await context.db
      .update(projects)
      .set({ siteKey: key, url: 'https://ceramics.example.com/' })
      .where(eq(projects.id, first.shop.projectId));
    const storage = memoryStorage();
    await storage.put(
      'private/guide',
      new TextEncoder().encode('Ceramics instructions'),
      'application/octet-stream',
    );
    const runtime = Fastify({ logger: false });
    registerStorefront(runtime, {
      db: context.db,
      commerce,
      storage,
      studioUrl: 'https://studio.example.com',
      rateLimit: { hit: () => ({ allowed: true }) },
    });
    try {
      const base = `/shops/${key}`;
      const detail = await runtime.inject({ url: `${base}/products/${first.digital.id}` });
      expect(detail.statusCode).toBe(200);
      expect(detail.body).toContain('Ceramics guide');
      expect(
        (await runtime.inject({ url: `${base}/products/${second.digital.id}` })).statusCode,
      ).toBe(404);
      const access = 't'.repeat(43);
      const order = await bookCheckout(context.db, first.shop, purchase(first.digital.id), access);
      const file = `${base}/orders/${order.id}/files/0`;
      expect((await runtime.inject({ url: `${file}?access=${access}` })).statusCode).toBe(404);
      await applyStripeEvent(context.db, eventFor(order, 'checkout.session.completed'));
      expect((await runtime.inject({ url: `${file}?access=${'z'.repeat(43)}` })).statusCode).toBe(
        404,
      );
      const download = await runtime.inject({ url: `${file}?access=${access}` });
      expect(download.statusCode).toBe(200);
      expect(download.headers['content-disposition']).toContain('guide.pdf');
      expect(download.body).toBe('Ceramics instructions');
    } finally {
      await runtime.close();
    }
  });
});
