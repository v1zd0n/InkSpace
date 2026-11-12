import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import type { RateLimiter } from '@ssb/runtime';

import { currentUser } from '../auth/routes.js';
import type { Database } from '../db/client.js';
import { countAttempt, tooManyAttemptsSchema } from '../limits.js';
import type { Mailer } from '../mail.js';
import { emailField, errors, timestamp } from '../schemas.js';
import { feedbackEmail, normalizeReport, saveFeedback } from './feedback.js';

const optionalText = (max: number) =>
  z.string().trim().max(max, { error: 'too_long' }).nullable().optional();

const feedbackRequestSchema = z
  .object({
    kind: z.literal('accessibility', { error: 'invalid' }),
    message: z
      .string({ error: (issue) => (issue.input === undefined ? 'required' : 'invalid') })
      .trim()
      .min(1, { error: 'required' })
      .max(2000, { error: 'too_long' }),
    page: optionalText(300).describe('Where it happened (an address or a description).'),
    assistiveTech: optionalText(200).describe(
      'Screen reader, magnifier, voice control… that the person uses.',
    ),
    email: emailField.nullable().describe('For an answer; null when the person wants none.'),
  })
  .meta({ id: 'FeedbackRequest' });

const feedbackReceiptSchema = z
  .object({ id: z.string(), receivedAt: timestamp })
  .meta({ id: 'FeedbackReceipt' });

export interface FeedbackOptions {
  db: Database;
  mailer: Mailer;
  /** Where reports are emailed (`FEEDBACK_EMAIL`); null: they are only kept. */
  feedbackEmail: string | null;
  /** Reports that were kept but could not be emailed. */
  warn: (line: string) => void;
  /** Counts reports per address (the server's: 5 an hour), so nobody floods the team's inbox. */
  attempts?: RateLimiter | null;
}

export const feedbackRoutes: FastifyPluginAsyncZod<FeedbackOptions> = async (
  app,
  { db, mailer, feedbackEmail: teamAddress, warn, attempts = null },
) => {
  app.post(
    '/feedback',
    {
      schema: {
        tags: ['feedback'],
        operationId: 'sendFeedback',
        summary: 'Report a problem with the accessibility of the studio',
        description:
          'The form of the accessibility statement (/accessibility) sends it. Anyone may send ' +
          'one, logged in or not; when someone is logged in, the report keeps who sent it. ' +
          'The email is only for an answer and is optional.',
        security: [],
        body: feedbackRequestSchema,
        response: {
          201: feedbackReceiptSchema,
          400: errors.validationFailed,
          429: tooManyAttemptsSchema,
        },
      },
    },
    async (request, reply) => {
      countAttempt(attempts, request, reply);
      const report = normalizeReport(request.body);
      const user = await currentUser(db, request);
      const receipt = await saveFeedback(db, report, user?.id ?? null);
      if (teamAddress) {
        // The report is kept either way; a failed email must not lose it or fail the sender.
        try {
          await mailer.send(feedbackEmail(teamAddress, report, receipt));
        } catch (error) {
          warn(`feedback ${receipt.id} was kept but not emailed: ${String(error)}`);
        }
      }
      return reply.code(201).send(receipt);
    },
  );
};
