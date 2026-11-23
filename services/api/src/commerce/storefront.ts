import { randomUUID } from 'node:crypto';
import { and, eq, isNull } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';

import type { Database } from '../db/client.js';
import { projects, shopOrders, shopProducts, shops } from '../db/schema.js';
import { HttpError } from '../errors.js';
import type { FileStorage } from '../media/storage.js';
import { checkoutInput, createCheckout, hash } from './checkout.js';
import type { Commerce } from './settings.js';

const escape = (value: unknown) =>
  String(value).replace(
    /[&<>"']/g,
    (character) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!,
  );
const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const money = (amount: number, currency: string, language: string) =>
  new Intl.NumberFormat(language, { style: 'currency', currency }).format(
    amount /
      10 **
        (new Intl.NumberFormat(language, { style: 'currency', currency }).resolvedOptions()
          .maximumFractionDigits ?? 2),
  );
const css = `
  :root{font:100% system-ui,sans-serif;color:#1b1429;background:#f7f3f9;color-scheme:light}
  body{margin:0}main{width:min(70rem,calc(100% - 2rem));margin:auto;padding:2rem 0 4rem}
  header{background:#23143d;color:#fff;border-radius:1.5rem;padding:clamp(1.5rem,6vw,5rem);margin-bottom:2rem}
  header a{color:inherit}h1{font-size:clamp(2.25rem,7vw,5.5rem);margin:.5rem 0;line-height:1.06;overflow-wrap:anywhere}
  .products{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(18rem,100%),1fr));gap:1rem}
  article,aside{padding:1.25rem;background:white;border:1px solid #dcd4e5;border-radius:1rem}
  article img{width:100%;aspect-ratio:4/3;object-fit:contain;border-radius:.6rem;background:#f5f1f7}
  label{display:block;margin:1rem 0}.details{white-space:pre-line;overflow-wrap:anywhere}
  input,select,button{font:inherit}input[type=number],select{min-height:2.75rem;padding:.35rem;max-width:100%}
  button,.action{display:inline-block;color:#fff;background:#4733b6;border:0;border-radius:.65rem;padding:.85rem 1.25rem;font-weight:700}
  button{cursor:pointer}.checkout{margin-top:1rem}a{color:#38218b}.status{padding:1rem;color:#17102d;background:#ece4ff;border-radius:.65rem}
  :focus-visible{outline:3px solid #6540e4;outline-offset:4px}
`;

function page(reply: FastifyReply, language: string, title: string, content: string, status = 200) {
  return reply
    .code(status)
    .type('text/html; charset=utf-8')
    .header('cache-control', 'no-store')
    .header('referrer-policy', 'no-referrer')
    .header('x-content-type-options', 'nosniff')
    .header(
      'content-security-policy',
      "default-src 'none'; style-src 'unsafe-inline'; img-src https: http:; form-action 'self' https://checkout.stripe.com; frame-ancestors 'none'; base-uri 'none'",
    )
    .send(
      `<!doctype html><html lang="${language}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)}</title><style>${css}</style><main>${content}</main></html>`,
    );
}

interface Options {
  db: Database;
  storage: FileStorage;
  commerce: Commerce;
  studioUrl: string;
  rateLimit: { hit(key: string): { allowed: boolean } };
}

export function registerStorefront(
  app: FastifyInstance,
  { db, storage, commerce, studioUrl, rateLimit }: Options,
) {
  const route = '/shops/:key';
  const find = async (key: string) => {
    if (!/^site_[\w-]{12,100}$/.test(key)) return null;
    const [row] = await db
      .select({ shop: shops, title: projects.name, settings: projects.settings, url: projects.url })
      .from(shops)
      .innerJoin(projects, eq(projects.id, shops.projectId))
      .where(eq(projects.siteKey, key));
    return row?.url ? row : null;
  };
  const notFound = (reply: FastifyReply) =>
    page(reply, 'en', 'Store', '<h1>Store unavailable</h1>', 404);
  const layout = (title: string, content: string, url?: string | null) =>
    `<header>${url ? `<a href="${escape(url)}">↗ ${escape(title)}</a>` : ''}<h1>${escape(title)}</h1></header>${content}`;
  const pictureOf = (image: string) => {
    if (!image || !URL.canParse(image, studioUrl)) return '';
    const url = new URL(image, studioUrl);
    return ['https:', 'http:'].includes(url.protocol)
      ? `<img src="${escape(url.href)}" alt="" loading="lazy">`
      : '';
  };

  app.get<{ Params: { key: string }; Querystring: { item?: string } }>(
    route,
    async (request, reply) => {
      const { key } = request.params;
      const store = await find(key);
      if (!store?.shop.enabled) return notFound(reply);
      const { projectId, currency, shipping, terms } = store.shop;
      const language = store.settings.language === 'en' ? 'en' : 'bg';
      const bg = language === 'bg';
      const products = await db
        .select()
        .from(shopProducts)
        .where(and(eq(shopProducts.projectId, projectId), eq(shopProducts.active, true)))
        .orderBy(shopProducts.name)
        .limit(300);
      const names = new Intl.DisplayNames([language], { type: 'region' });
      const countries = Object.keys(shipping)
        .map(
          (country) =>
            `<option value="${escape(country)}">${escape(names.of(country))} · ${escape(money(shipping[country]!, currency, language))}</option>`,
        )
        .join('');
      const items = products
        .map((product) => {
          const sold = product.stock === 0;
          const selected = request.query.item === product.id;
          return `<article${selected ? ' id="selected-product"' : ''}>${pictureOf(product.image)}
      ${product.collection ? `<p>${escape(product.collection)}</p>` : ''}
      <h2><a href="/shops/${key}/products/${product.id}">${escape(product.name)}</a></h2>${product.variant ? `<p>${escape(product.variant)}</p>` : ''}<p class="details">${escape(product.description)}</p>
        <strong>${escape(money(product.price, currency, language))}</strong>
        ${
          sold
            ? `<p>${bg ? 'Изчерпан' : 'Sold out'}</p>`
            : `<label>${bg ? 'Количество' : 'Quantity'} · ${escape(product.name)}${product.variant ? ` / ${escape(product.variant)}` : ''}
        <input name="q-${product.id}" type="number" min="0" max="${Math.min(99, product.stock ?? 99)}" value="${selected ? 1 : 0}"></label>`
        }
      </article>`;
        })
        .join('');
      const content = `<form method="post" action="/shops/${key}/checkout">
      <input type="hidden" name="key" value="${randomUUID()}"><div class="products">${items}</div>
      <aside class="checkout">
        ${countries ? `<label>${bg ? 'Доставка до' : 'Ship to'} <select name="country"><option value="">—</option>${countries}</select></label>` : ''}
        <details><summary>${bg ? 'Условия на магазина' : 'Store terms'}</summary><p class="details">${escape(terms)}</p></details>
        ${products.some((product) => product.fileKey) ? `<label><input type="checkbox" name="digital" value="yes"> ${bg ? 'Съгласявам се с незабавна доставка на дигиталното съдържание след плащане и разбирам, че при започване на доставката губя правото на отказ за него.' : 'I consent to immediate supply of digital content after payment and acknowledge that I lose my right of withdrawal for that content once supply begins.'}</label>` : ''}
        <button>${bg ? 'Към плащане' : 'Continue to payment'}</button>
      </aside></form>`;
      return page(reply, language, store.title, layout(store.title, content, store.url));
    },
  );

  app.get<{ Params: { key: string; id: string } }>(
    `${route}/products/:id`,
    async ({ params: { key, id } }, reply) => {
      const store = await find(key);
      if (!store?.shop.enabled || !z.uuid().safeParse(id).success) return notFound(reply);
      const [product] = await db
        .select()
        .from(shopProducts)
        .where(
          and(
            eq(shopProducts.projectId, store.shop.projectId),
            eq(shopProducts.id, id),
            eq(shopProducts.active, true),
          ),
        );
      if (!product) return notFound(reply);
      const language = store.settings.language === 'en' ? 'en' : 'bg';
      const bg = language === 'bg';
      const back = `/shops/${key}`;
      const detail = `<article>${pictureOf(product.image)}
      ${product.collection ? `<p>${escape(product.collection)}</p>` : ''}
      ${product.variant ? `<p>${escape(product.variant)}</p>` : ''}
      <p class="details">${escape(product.description)}</p>
      <p><strong>${escape(money(product.price, store.shop.currency, language))}</strong></p>
      <p>${product.fileKey ? (bg ? 'Дигитален файл след плащане' : 'Digital download after payment') : bg ? 'Физическа доставка' : 'Physical delivery'}</p>
      ${
        product.stock === 0
          ? `<p>${bg ? 'Изчерпан' : 'Sold out'}</p>`
          : `<p><a class="action" href="${back}?item=${id}#selected-product">${bg ? 'Добави в количката' : 'Add to basket'}</a></p>`
      }
      <a href="${back}">${bg ? 'Обратно към каталога' : 'Back to catalogue'}</a>
    </article>`;
      return page(reply, language, product.name, layout(product.name, detail, back));
    },
  );

  app.post<{ Params: { key: string } }>(`${route}/checkout`, async (request, reply) => {
    const { key } = request.params;
    const store = await find(key);
    if (!store?.shop.enabled || !store.shop.accountId) return notFound(reply);
    const back = `/shops/${key}`;
    const language = store.settings.language === 'en' ? 'en' : 'bg';
    const fail = (status: number, message: string) =>
      page(
        reply,
        language,
        store.title,
        layout(
          store.title,
          `<p class="status">${escape(message)}</p><a href="${back}">${language === 'bg' ? 'Към магазина' : 'Back to store'}</a>`,
        ),
        status,
      );
    if (!rateLimit.hit(`shop-checkout:${request.ip}:${key}`).allowed)
      return fail(429, 'Try again shortly.');
    // Browser checkout is same-origin with the hosted catalog.
    if (request.headers.origin !== new URL(commerce.runtimeUrl).origin)
      return fail(403, 'Request not allowed.');
    const body = request.body as Record<string, string> | undefined;
    const parsed = checkoutInput.safeParse({
      key: body?.key,
      country: body?.country || undefined,
      acceptDigital: body?.digital === 'yes',
      items: Object.entries(body ?? {})
        .filter(([name, quantity]) => name.startsWith('q-') && Number(quantity) > 0)
        .map(([name, quantity]) => ({ id: name.slice(2), quantity: Number(quantity) })),
    });
    if (!parsed.success)
      return fail(
        400,
        language === 'bg'
          ? 'Избери продукти и провери количествата.'
          : 'Choose products and check their quantities.',
      );
    try {
      const url = await createCheckout(
        db,
        commerce.stripe,
        commerce.accessSecret,
        store.shop,
        parsed.data,
        `${commerce.runtimeUrl}${back}`,
      );
      return reply.code(303).redirect(url);
    } catch (error) {
      request.log.warn(
        { code: error instanceof HttpError ? error.code : 'stripe_unavailable' },
        'Checkout could not start',
      );
      return fail(
        error instanceof HttpError ? error.statusCode : 503,
        error instanceof HttpError ? error.message : 'Payment is temporarily unavailable.',
      );
    }
  });

  const findOrder = async (key: string, orderId: string, access: unknown) => {
    if (!z.uuid().safeParse(orderId).success || !token.safeParse(access).success) return null;
    const store = await find(key);
    if (!store) return null;
    const [order] = await db
      .select()
      .from(shopOrders)
      .where(
        and(
          eq(shopOrders.id, orderId),
          eq(shopOrders.projectId, store.shop.projectId),
          eq(shopOrders.accessHash, hash(access as string)),
        ),
      );
    return order ? { order, store } : null;
  };

  app.get<{ Params: { key: string; id: string }; Querystring: { access?: string } }>(
    `${route}/orders/:id`,
    { logLevel: 'silent' },
    async ({ params: { key, id }, query: { access } }, reply) => {
      const data = await findOrder(key, id, access);
      if (!data) return notFound(reply);
      const { order, store } = data;
      const language = store.settings.language === 'en' ? 'en' : 'bg';
      const bg = language === 'bg';
      const states = bg
        ? {
            pending: 'Очакваме потвърждение на плащането. Обнови страницата след малко.',
            paid: 'Платена',
            expired: 'Изтекла',
            refunded: 'Възстановена',
            disputed: 'Оспорена',
          }
        : {
            pending: 'Waiting for payment confirmation. Refresh in a moment.',
            paid: 'Paid',
            expired: 'Expired',
            refunded: 'Refunded',
            disputed: 'Disputed',
          };
      const status = `<p class="status">${states[order.status]}</p>`;
      const tracking = order.tracking
        ? `<p>${bg ? 'Пратка' : 'Shipment'}: ${escape(order.carrier)} · ${escape(order.tracking)}</p>`
        : '';
      const lineItems = order.lines
        .map(
          (line, index) =>
            `<li>${escape(line.name)} × ${line.quantity}${
              order.status === 'paid' && line.fileKey
                ? ` · <a href="./${id}/files/${index}?access=${encodeURIComponent(access!)}">${bg ? 'Изтегли' : 'Download'} ${escape(line.name)}</a>`
                : ''
            }</li>`,
        )
        .join('');
      const withdrawal = order.withdrawalAt
        ? `<p class="status">${bg ? 'Искането ти за отказ е изпратено до магазина.' : 'Your withdrawal request was sent to the store.'}</p>`
        : order.status === 'paid'
          ? `<details><summary>${bg ? 'Отказ от поръчка' : 'Withdraw from the order'}</summary>
          <form method="post" action="/shops/${key}/orders/${id}/withdraw">
          <input type="hidden" name="access" value="${escape(access)}">
          <label>${bg ? 'Бележка (по избор)' : 'Note (optional)'}<br><textarea name="note" maxlength="600"></textarea></label>
          <button>${bg ? 'Изпрати заявка за отказ' : 'Submit withdrawal request'}</button></form></details>`
          : '';
      return page(
        reply,
        language,
        store.title,
        layout(
          bg ? 'Поръчка' : 'Order',
          `<p>${escape(id)}</p>${status}<ul>${lineItems}</ul>${tracking}<p><strong>${escape(money(order.total, order.currency, language))}</strong></p>${withdrawal}<a href="/shops/${key}">${escape(store.title)}</a>`,
        ),
      );
    },
  );
  app.post<{ Params: { key: string; id: string } }>(
    `${route}/orders/:id/withdraw`,
    { logLevel: 'silent' },
    async (request, reply) => {
      const { key, id } = request.params;
      if (request.headers.origin !== new URL(commerce.runtimeUrl).origin) return notFound(reply);
      const body = z
        .object({ access: token, note: z.string().trim().max(600).default('') })
        .safeParse(request.body);
      if (!body.success) return notFound(reply);
      const data = await findOrder(key, id, body.data.access);
      if (!data || data.order.status !== 'paid') return notFound(reply);
      await db
        .update(shopOrders)
        .set({ withdrawalAt: new Date(), withdrawalNote: body.data.note || null })
        .where(
          and(
            eq(shopOrders.id, id),
            eq(shopOrders.status, 'paid'),
            isNull(shopOrders.withdrawalAt),
          ),
        );
      return reply
        .code(303)
        .redirect(`/shops/${key}/orders/${id}?access=${encodeURIComponent(body.data.access)}`);
    },
  );
  app.get<{ Params: { key: string; id: string; index: string }; Querystring: { access?: string } }>(
    `${route}/orders/:id/files/:index`,
    { logLevel: 'silent' },
    async ({ params: { key, id, index }, query: { access } }, reply) => {
      const data = await findOrder(key, id, access);
      const line = data?.order.lines[Number(index)];
      if (data?.order.status !== 'paid' || !line?.fileKey || !line.fileName) return notFound(reply);
      const file = await storage.get(line.fileKey);
      if (!file) return notFound(reply);
      return reply
        .type('application/octet-stream')
        .header('cache-control', 'no-store')
        .header('x-content-type-options', 'nosniff')
        .header(
          'content-disposition',
          `attachment; filename*=UTF-8''${encodeURIComponent(line.fileName)}`,
        )
        .send(Buffer.from(file.bytes));
    },
  );
}
