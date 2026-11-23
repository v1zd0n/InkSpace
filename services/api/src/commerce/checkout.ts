import { createHash, createHmac } from 'node:crypto';
import { and, eq, inArray, or, sql } from 'drizzle-orm';
import type Stripe from 'stripe';
import { z } from 'zod';

import type { Database, Executor } from '../db/client.js';
import { shopEvents, shopOrders, shopProducts, shops } from '../db/schema.js';
import { HttpError, notFound } from '../errors.js';

export const euCountries = [
  'AT',
  'BE',
  'BG',
  'HR',
  'CY',
  'CZ',
  'DK',
  'EE',
  'FI',
  'FR',
  'DE',
  'GR',
  'HU',
  'IE',
  'IT',
  'LV',
  'LT',
  'LU',
  'MT',
  'NL',
  'PL',
  'PT',
  'RO',
  'SK',
  'SI',
  'ES',
  'SE',
] as const;
export const checkoutInput = z
  .object({
    key: z.uuid(),
    items: z
      .array(z.object({ id: z.uuid(), quantity: z.number().int().min(1).max(99) }))
      .min(1)
      .max(30),
    country: z.enum(euCountries).optional(),
    acceptDigital: z.boolean().default(false),
  })
  .refine(({ items }) => new Set(items.map(({ id }) => id)).size === items.length);

export const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const tokenFor = (secret: string, projectId: string, key: string) =>
  createHmac('sha256', secret).update(`${projectId}:${key}`).digest('base64url');

export type Shop = typeof shops.$inferSelect;
type Order = typeof shopOrders.$inferSelect;
type Checkout = z.infer<typeof checkoutInput>;

const conflict = (code: string, message: string) => new HttpError(409, code, message);
const projectOrder = (projectId: string, key: string) =>
  and(eq(shopOrders.projectId, projectId), eq(shopOrders.checkoutKey, key));

export async function bookCheckout(db: Database, shop: Shop, input: Checkout, token: string) {
  return db.transaction(async (tx): Promise<Order> => {
    // Serialize checkout setup for this shop until its order and stock reservation are committed.
    const [current] = await tx
      .select()
      .from(shops)
      .where(eq(shops.projectId, shop.projectId))
      .for('update');
    if (!current?.enabled || !current.accountId || current.accountId !== shop.accountId) {
      throw conflict('shop_disabled', 'Checkout is unavailable');
    }
    const [existing] = await tx
      .select()
      .from(shopOrders)
      .where(projectOrder(shop.projectId, input.key));
    if (existing) return existing;
    const products = await tx
      .select()
      .from(shopProducts)
      .where(
        and(
          eq(shopProducts.projectId, shop.projectId),
          inArray(
            shopProducts.id,
            input.items.map((item) => item.id),
          ),
          eq(shopProducts.active, true),
        ),
      )
      .orderBy(shopProducts.id)
      .for('update');
    if (products.length !== input.items.length) throw notFound('Product');
    const physical = products.some((product) => !product.fileKey);
    const digital = products.some((product) => Boolean(product.fileKey));
    const shippingAmount = physical && input.country ? current.shipping[input.country] : undefined;
    if (physical && shippingAmount === undefined)
      throw conflict('shipping_unavailable', 'Choose an available shipping destination');
    if (digital && !input.acceptDigital)
      throw conflict('digital_consent_required', 'Confirm immediate digital delivery');
    const lines = [];
    for (const product of products) {
      const quantity = input.items.find((item) => item.id === product.id)!.quantity;
      if (product.stock !== null && quantity > product.stock) {
        throw conflict('stock_unavailable', 'An item has insufficient stock');
      }
      if (product.stock !== null) {
        await tx
          .update(shopProducts)
          .set({ stock: product.stock - quantity })
          .where(eq(shopProducts.id, product.id));
      }
      lines.push({
        productId: product.id,
        name: product.variant ? `${product.name} / ${product.variant}` : product.name,
        quantity,
        unitAmount: product.price,
        taxCode: product.taxCode,
        fileKey: product.fileKey,
        fileName: product.fileName,
      });
    }
    const total = lines.reduce(
      (sum, line) => sum + line.unitAmount * line.quantity,
      shippingAmount ?? 0,
    );
    if (total > 99_999_999) throw conflict('total_limit', 'The cart exceeds the maximum total');
    const [order] = await tx
      .insert(shopOrders)
      .values({
        projectId: current.projectId,
        accountId: current.accountId,
        checkoutKey: input.key,
        accessHash: hash(token),
        currency: current.currency,
        shippingCountry: physical ? input.country! : null,
        shippingAmount: shippingAmount ?? 0,
        lines,
        total,
        status: 'pending',
        digitalTerms: digital ? current.terms : null,
      })
      .returning();
    return order!;
  });
}

export async function createCheckout(
  db: Database,
  stripe: Stripe,
  secret: string,
  shop: Shop,
  input: Checkout,
  storefront: string,
) {
  const token = tokenFor(secret, shop.projectId, input.key);
  const order = await bookCheckout(db, shop, input, token);
  const statusUrl = orderLink(storefront, order, secret);
  if (order.status === 'paid') return statusUrl;
  if (order.status !== 'pending') throw conflict('order_closed', 'Start a new checkout');
  const scope = { stripeAccount: order.accountId };
  let session: Stripe.Checkout.Session;
  if (order.sessionId) {
    session = await stripe.checkout.sessions.retrieve(order.sessionId, {}, scope);
    if (session.status === 'complete') return statusUrl;
  } else {
    try {
      session = await stripe.checkout.sessions.create(
        {
          mode: 'payment',
          allowed_payment_method_types: ['card'],
          allow_promotion_codes: true,
          expires_at: Math.floor(order.createdAt.getTime() / 1000) + 36 * 60,
          automatic_tax: { enabled: true },
          billing_address_collection: 'required',
          client_reference_id: order.id,
          metadata: { orderId: order.id, projectId: shop.projectId },
          payment_intent_data: { metadata: { orderId: order.id, projectId: shop.projectId } },
          success_url: statusUrl,
          cancel_url: storefront,
          line_items: order.lines.map((line) => ({
            quantity: line.quantity,
            price_data: {
              currency: order.currency,
              unit_amount: line.unitAmount,
              tax_behavior: 'inclusive',
              product_data: {
                name: line.name,
                ...(line.taxCode ? { tax_code: line.taxCode } : {}),
              },
            },
          })),
          ...(order.shippingCountry
            ? {
                shipping_address_collection: {
                  allowed_countries: [
                    order.shippingCountry as Stripe.Checkout.SessionCreateParams.ShippingAddressCollection.AllowedCountry,
                  ],
                },
                shipping_options: [
                  {
                    shipping_rate_data: {
                      display_name: 'Standard shipping',
                      type: 'fixed_amount',
                      tax_behavior: 'inclusive',
                      fixed_amount: { amount: order.shippingAmount, currency: order.currency },
                    },
                  },
                ],
              }
            : {}),
        },
        { ...scope, idempotencyKey: `sketchy-checkout-${order.id}` },
      );
    } catch (error) {
      // A definite rejection did not create a session. Keep reservations on ambiguous network
      // failures, so a retry with the same key can recover the original Stripe session.
      if (
        error &&
        typeof error === 'object' &&
        'type' in error &&
        [
          'StripeInvalidRequestError',
          'StripeAuthenticationError',
          'StripePermissionError',
        ].includes(String(error.type))
      ) {
        await db.transaction(async (tx) => {
          const [current] = await tx
            .select()
            .from(shopOrders)
            .where(eq(shopOrders.id, order.id))
            .for('update');
          if (current?.status !== 'pending' || current.sessionId) return;
          await release(tx, current);
          await tx
            .update(shopOrders)
            .set({ status: 'expired' })
            .where(eq(shopOrders.id, current.id));
        });
      }
      throw error;
    }
    await db.update(shopOrders).set({ sessionId: session.id }).where(eq(shopOrders.id, order.id));
  }
  if (!session.url) throw conflict('order_closed', 'Start a new checkout');
  return session.url;
}

export function orderLink(
  storefront: string,
  order: Pick<Order, 'id' | 'projectId' | 'checkoutKey'>,
  secret: string,
) {
  const token = tokenFor(secret, order.projectId, order.checkoutKey);
  return `${storefront}/orders/${order.id}?access=${encodeURIComponent(token)}`;
}

async function release(tx: Executor, order: Order) {
  for (const line of order.lines) {
    await tx
      .update(shopProducts)
      .set({ stock: sql`${shopProducts.stock} + ${line.quantity}` })
      .where(and(eq(shopProducts.id, line.productId), eq(shopProducts.projectId, order.projectId)));
  }
}

export async function applyStripeEvent(db: Database, event: Stripe.Event) {
  if (!event.account) return;
  const accountId = event.account;
  await db.transaction(async (tx) => {
    const inserted = await tx
      .insert(shopEvents)
      .values({ id: event.id })
      .onConflictDoNothing()
      .returning();
    if (!inserted.length) return;
    switch (event.type) {
      case 'checkout.session.completed':
      case 'checkout.session.expired': {
        const session = event.data.object;
        const orderId = session.metadata?.orderId;
        if (!z.uuid().safeParse(orderId).success) return;
        const [order] = await tx
          .select()
          .from(shopOrders)
          .where(and(eq(shopOrders.id, orderId!), eq(shopOrders.accountId, accountId)))
          .for('update');
        if (
          !order ||
          order.status !== 'pending' ||
          (order.sessionId && order.sessionId !== session.id)
        )
          return;
        if (event.type === 'checkout.session.expired') {
          await release(tx, order);
          await tx.update(shopOrders).set({ status: 'expired' }).where(eq(shopOrders.id, order.id));
        } else if (
          (session.payment_status === 'paid' || session.payment_status === 'no_payment_required') &&
          session.amount_subtotal === order.total - order.shippingAmount &&
          session.amount_total !== null &&
          session.amount_total >= 0 &&
          session.amount_total <= order.total &&
          session.currency === order.currency
        ) {
          const address = session.collected_information?.shipping_details;
          await tx
            .update(shopOrders)
            .set({
              status:
                order.refunded >= session.amount_total && order.refunded > 0 ? 'refunded' : 'paid',
              total: session.amount_total,
              sessionId: session.id,
              email: session.customer_details?.email ?? null,
              paymentId:
                typeof session.payment_intent === 'string'
                  ? session.payment_intent
                  : (session.payment_intent?.id ?? null),
              tax: session.total_details?.amount_tax ?? 0,
              address: address ? { ...address } : null,
            })
            .where(eq(shopOrders.id, order.id));
        }
        return;
      }
      case 'charge.refunded': {
        const charge = event.data.object;
        const payment = charge.payment_intent;
        if (typeof payment !== 'string') return;
        const orderId = z.uuid().safeParse(charge.metadata?.orderId);
        const [order] = await tx
          .select()
          .from(shopOrders)
          .where(
            and(
              or(
                eq(shopOrders.paymentId, payment),
                orderId.success ? eq(shopOrders.id, orderId.data) : undefined,
              ),
              eq(shopOrders.accountId, accountId),
            ),
          )
          .for('update');
        if (
          !order ||
          order.currency !== charge.currency ||
          charge.amount_refunded <= order.refunded ||
          (order.paymentId && order.paymentId !== payment)
        )
          return;
        await tx
          .update(shopOrders)
          .set({
            refunded: charge.amount_refunded,
            paymentId: payment,
            status: charge.refunded && order.status !== 'pending' ? 'refunded' : order.status,
          })
          .where(eq(shopOrders.id, order.id));
        return;
      }
      case 'charge.dispute.created': {
        const payment = event.data.object.payment_intent;
        if (typeof payment !== 'string') return;
        await tx
          .update(shopOrders)
          .set({ status: 'disputed' })
          .where(
            and(
              eq(shopOrders.paymentId, payment),
              eq(shopOrders.accountId, accountId),
              eq(shopOrders.status, 'paid'),
            ),
          );
        return;
      }
    }
  });
}
