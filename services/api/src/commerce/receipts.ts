import { and, asc, eq, isNotNull, isNull, lt, or } from 'drizzle-orm';

import type { Database } from '../db/client.js';
import { projects, shopOrders } from '../db/schema.js';
import type { Mailer } from '../mail.js';
import { orderLink } from './checkout.js';
import type { Commerce } from './settings.js';

export function startOrderReceipts(
  db: Database,
  mailer: Mailer,
  commerce: Commerce,
  onError: () => void,
) {
  let running = false;
  const sendNext = async () => {
    if (running) return;
    running = true;
    try {
      const order = await db.transaction(async (tx) => {
        const [row] = await tx
          .select()
          .from(shopOrders)
          .where(
            and(
              eq(shopOrders.status, 'paid'),
              isNull(shopOrders.receiptSentAt),
              isNotNull(shopOrders.email),
              or(
                isNull(shopOrders.receiptAttemptAt),
                lt(shopOrders.receiptAttemptAt, new Date(Date.now() - 300_000)),
              ),
            ),
          )
          .orderBy(asc(shopOrders.createdAt))
          .limit(1)
          .for('update', { skipLocked: true });
        if (!row) return null;
        await tx
          .update(shopOrders)
          .set({ receiptAttemptAt: new Date() })
          .where(eq(shopOrders.id, row.id));
        return row;
      });
      if (!order?.email) return;
      const [project] = await db
        .select({ key: projects.siteKey, name: projects.name, settings: projects.settings })
        .from(projects)
        .where(eq(projects.id, order.projectId));
      if (!project?.key) return;
      const bg = project.settings.language !== 'en';
      const link = orderLink(
        `${commerce.runtimeUrl}/shops/${project.key}`,
        order,
        commerce.accessSecret,
      );
      const items = order.lines.map((line) => `${line.name} × ${line.quantity}`).join('\n');
      await mailer.send({
        to: order.email,
        subject: bg
          ? `Потвърдена поръчка от ${project.name}`
          : `Order confirmed by ${project.name}`,
        text: [
          items,
          bg ? 'Статус и дигитални покупки:' : 'Order status and digital purchases:',
          link,
          order.digitalTerms ?? '',
        ].join('\n\n'),
      });
      await db
        .update(shopOrders)
        .set({ receiptSentAt: new Date() })
        .where(eq(shopOrders.id, order.id));
    } catch {
      onError();
    } finally {
      running = false;
    }
  };
  const timer = setInterval(() => void sendNext(), 10_000);
  timer.unref();
  return () => clearInterval(timer);
}
